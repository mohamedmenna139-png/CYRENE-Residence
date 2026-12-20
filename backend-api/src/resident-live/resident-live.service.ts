import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma, Role } from "@prisma/client";
import { randomUUID } from "crypto";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../common/audit/audit.service";
import { CheckCaseDto, ContentDto, CreateCaseDto, ReviewCaseDto } from "./resident-live.dto";

type Actor = { sub: string; role: Role };
type CaseRow = { id: string; ownerId: string; unitId: string; kind: string; status: string; assignedSecurityUserId: string | null; startsAt: Date | null; endsAt: Date | null; userId: string };
const CASE_SELECT = Prisma.sql`SELECT c.*, jsonb_build_object('fullName',o."fullName") AS owner,
  jsonb_build_object('number',u."number",'building',u."building",'block',u."block") AS unit,
  CASE WHEN l.id IS NULL THEN NULL ELSE jsonb_build_object('title',l.title) END AS content,
  COALESCE((SELECT jsonb_agg(jsonb_build_object('id',e.id,'action',e.action,'actorRole',e."actorRole",'note',e.note,'createdAt',e."createdAt") ORDER BY e."createdAt") FROM "ResidentCaseEvent" e WHERE e."caseId"=c.id),'[]'::jsonb) AS events
  FROM "ResidentCase" c JOIN "Owner" o ON o.id=c."ownerId" JOIN "Unit" u ON u.id=c."unitId" LEFT JOIN "ResidentContent" l ON l.id=c."contentId"`;

@Injectable()
export class ResidentLiveService {
  constructor(private readonly db: PrismaService, private readonly audit: AuditService) {}
  private async active(actor: Actor) {
    const user = await this.db.user.findUnique({where:{id:actor.sub},select:{role:true,status:true}});
    if (!user || user.status !== "ACTIVE" || user.role !== actor.role) throw new ForbiddenException("Inactive account");
  }
  async content(actor: Actor, admin = false) {
    await this.active(actor);
    return this.db.$queryRaw`SELECT * FROM "ResidentContent" ${admin ? Prisma.empty : Prisma.sql`WHERE published=true AND ("endsAt" IS NULL OR "endsAt" >= CURRENT_TIMESTAMP)`} ORDER BY "createdAt" DESC LIMIT 200`;
  }
  async createContent(actor: Actor, dto: ContentDto) {
    await this.active(actor);
    if (!dto.title.trim() || !dto.description.trim()) throw new BadRequestException("Title and details are required");
    const starts = dto.startsAt ? new Date(dto.startsAt) : null, ends = dto.endsAt ? new Date(dto.endsAt) : null;
    if (starts && ends && ends <= starts) throw new BadRequestException("Invalid period");
    const id = randomUUID();
    await this.db.$executeRaw`INSERT INTO "ResidentContent" ("id","kind","title","description","published","startsAt","endsAt") VALUES (${id},${dto.kind},${dto.title.trim()},${dto.description.trim()},${dto.published},${starts},${ends})`;
    await this.audit.log({actorId:actor.sub,action:"resident.content.create",entityType:"ResidentContent",entityId:id,outcome:"SUCCESS"});
    return {id};
  }
  async publish(actor: Actor, id: string, published: boolean) {
    await this.active(actor);
    const count = await this.db.$executeRaw`UPDATE "ResidentContent" SET published=${published} WHERE id=${id}`;
    if (!count) throw new NotFoundException("Content not found");
    await this.audit.log({actorId:actor.sub,action:"resident.content.publish",entityType:"ResidentContent",entityId:id,outcome:"SUCCESS"});
    return {id,published};
  }
  async securityStaff(actor: Actor) {
    await this.active(actor);
    return this.db.securityStaff.findMany({where:{user:{status:"ACTIVE",role:"SECURITY"}},select:{userId:true,fullName:true},orderBy:{fullName:"asc"}});
  }
  async list(actor: Actor) {
    await this.active(actor);
    const filter = actor.role === "ADMIN" ? Prisma.empty : actor.role === "OWNER" ? Prisma.sql`WHERE o."userId"=${actor.sub}` : Prisma.sql`WHERE c."assignedSecurityUserId"=${actor.sub} AND c.kind='AWAY_WATCH' AND c.status='APPROVED' AND u."ownerId"=c."ownerId" AND (c."endsAt" >= CURRENT_TIMESTAMP)`;
    return this.db.$queryRaw(Prisma.sql`${CASE_SELECT} ${filter} ORDER BY c."createdAt" DESC LIMIT 200`);
  }
  private async event(tx: Prisma.TransactionClient, actor: Actor, id: string, action: string, note: string) {
    await tx.$executeRaw`INSERT INTO "ResidentCaseEvent" ("id","caseId","actorId","actorRole","action","note") VALUES (${randomUUID()},${id},${actor.sub},${actor.role},${action},${note})`;
  }
  async createCase(actor: Actor, dto: CreateCaseDto) {
    await this.active(actor);
    const owner = await this.db.owner.findUnique({where:{userId:actor.sub},select:{id:true}});
    if (!owner) throw new ForbiddenException("Owner profile required");
    const starts = dto.startsAt ? new Date(dto.startsAt) : null, ends = dto.endsAt ? new Date(dto.endsAt) : null;
    if (!dto.details.trim()) throw new BadRequestException("Details required");
    if ((starts && ends && ends <= starts) || (dto.kind === "AWAY_WATCH" && (!starts || !ends || ends <= new Date()))) throw new BadRequestException("Choose a valid monitoring period");
    const id = randomUUID();
    await this.db.$transaction(async tx => {
      const unit = await tx.unit.findFirst({where:{id:dto.unitId,ownerId:owner.id},select:{id:true}});
      if (!unit) throw new NotFoundException("Unit not found");
      await tx.$executeRaw`INSERT INTO "ResidentCase" ("id","kind","ownerId","unitId","details","startsAt","endsAt") VALUES (${id},${dto.kind},${owner.id},${unit.id},${dto.details.trim()},${starts},${ends})`;
      await this.event(tx,actor,id,"OPEN","Request submitted");
      const admins=await tx.user.findMany({where:{role:"ADMIN",status:"ACTIVE"},select:{id:true}});
      if(admins.length) await tx.managementNotice.createMany({data:admins.map(a=>({recipientId:a.id,title:"طلب جديد من السكان",body:dto.kind}))});
    });
    await this.audit.log({actorId:actor.sub,action:"resident.case.create",entityType:"ResidentCase",entityId:id,outcome:"SUCCESS"});
    return {id,status:"OPEN"};
  }
  private async locked(tx: Prisma.TransactionClient, id: string): Promise<CaseRow> {
    const rows=await tx.$queryRaw<CaseRow[]>`SELECT c.*,o."userId" FROM "ResidentCase" c JOIN "Owner" o ON o.id=c."ownerId" WHERE c.id=${id} FOR UPDATE OF c`;
    if (!rows[0]) throw new NotFoundException("Case not found");
    return rows[0];
  }
  async review(actor: Actor, id: string, dto: ReviewCaseDto) {
    await this.active(actor);
    const note=dto.note.trim();
    if(note.length<3) throw new BadRequestException("Add a response note");
    await this.db.$transaction(async tx=>{
      const row=await this.locked(tx,id);
      const allowed=row.status==="OPEN"?["APPROVED","REJECTED","CANCELLED"]:row.status==="APPROVED"?["COMPLETED","CANCELLED"]:[];
      if(!allowed.includes(dto.status)) throw new ConflictException("Case already processed");
      let assignee=row.assignedSecurityUserId;
      if(dto.status==="APPROVED"){
        if(!await tx.unit.findFirst({where:{id:row.unitId,ownerId:row.ownerId}})) throw new ConflictException("Unit ownership has changed");
        if(row.kind==="AWAY_WATCH"){
          if(!row.endsAt || row.endsAt<=new Date()) throw new ConflictException("Monitoring period expired");
          if(!dto.assignedSecurityUserId) throw new BadRequestException("Select a security officer");
          const staff=await tx.securityStaff.findFirst({where:{userId:dto.assignedSecurityUserId,user:{status:"ACTIVE",role:"SECURITY"}}});
          if(!staff) throw new BadRequestException("Select an active security officer");
          assignee=staff.userId;
          await tx.managementNotice.create({data:{recipientId:assignee,title:"مراقبة وحدة",body:"تم إسناد طلب متابعة وحدة إليك"}});
        }
      }
      await tx.$executeRaw`UPDATE "ResidentCase" SET status=${dto.status},"assignedSecurityUserId"=${assignee} WHERE id=${id}`;
      await this.event(tx,actor,id,dto.status,note);
      await tx.managementNotice.create({data:{recipientId:row.userId,title:"تحديث طلب السكان",body:note}});
    });
    await this.audit.log({actorId:actor.sub,action:"resident.case.review",entityType:"ResidentCase",entityId:id,outcome:"SUCCESS"});
    return {id,status:dto.status};
  }
  /** A resident may withdraw their own request while it is still open or approved. */
  async cancelByOwner(actor: Actor, id: string) {
    await this.active(actor);
    await this.db.$transaction(async tx=>{
      const row=await this.locked(tx,id);
      // 404 for someone else's case: never confirm it exists.
      if(row.userId!==actor.sub) throw new NotFoundException("Case not found");
      if(!["OPEN","APPROVED"].includes(row.status)) throw new ConflictException("Case already processed");
      await tx.$executeRaw`UPDATE "ResidentCase" SET status='CANCELLED' WHERE id=${id}`;
      await this.event(tx,actor,id,"CANCELLED","Cancelled by resident");
      const admins=await tx.user.findMany({where:{role:"ADMIN",status:"ACTIVE"},select:{id:true}});
      if(admins.length) await tx.managementNotice.createMany({data:admins.map(a=>({recipientId:a.id,title:"إلغاء طلب من السكان",body:row.kind}))});
    });
    await this.audit.log({actorId:actor.sub,action:"resident.case.cancel",entityType:"ResidentCase",entityId:id,outcome:"SUCCESS"});
    return {id,status:"CANCELLED"};
  }
  async check(actor: Actor,id:string,dto:CheckCaseDto) {
    await this.active(actor);
    const note=dto.note.trim();
    if(note.length<3) throw new BadRequestException("Enter the check result");
    await this.db.$transaction(async tx=>{
      const row=await this.locked(tx,id);
      if(row.assignedSecurityUserId!==actor.sub || row.kind!=="AWAY_WATCH") throw new NotFoundException("Case not found");
      const now=new Date();
      if(row.status!=="APPROVED" || !row.startsAt || !row.endsAt || now<row.startsAt || now>row.endsAt) throw new ConflictException("Monitoring not active");
      if(!await tx.unit.findFirst({where:{id:row.unitId,ownerId:row.ownerId}})) throw new ConflictException("Unit ownership has changed");
      await this.event(tx,actor,id,"CHECK",note);
      await tx.managementNotice.create({data:{recipientId:row.userId,title:"نتيجة متابعة الوحدة",body:note}});
    });
    await this.audit.log({actorId:actor.sub,action:"resident.case.check",entityType:"ResidentCase",entityId:id,outcome:"SUCCESS"});
    return {id,success:true};
  }
}
