import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { createHash } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { LoginThrottleService } from '../common/security/login-throttle.service';
import { ActivateOwnerDto, MobileRequestDto, MobileReviewDto, MobileComplaintDto, MobileInviteDto } from './mobile-owner.dto';

type Tx=Prisma.TransactionClient;
type Json=Record<string,any>;
const ascii=(s:string)=>s.replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)-(c.charCodeAt(0)>=1776?1776:1632)));
export const normalizeName=(s:string)=>s.normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('en');
export const normalizeIdentity=(s:string)=>ascii(s).normalize('NFKC').trim().replace(/[\s-]/g,'').toUpperCase();
export function normalizePhone(s:string){const v=ascii(s).replace(/[\s()-]/g,'');return v.startsWith('+20')?'0'+v.slice(3):v.startsWith('0020')?'0'+v.slice(4):v;}
const digest=(s:string)=>createHash('sha256').update(s).digest('hex');
// A fixed bcrypt hash is evaluated even if an unknown account is submitted.
const dummy='$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6Ttxzm8vJiU7kgTY1UiY2qIz/eL2a';

@Injectable()
export class MobileOwnerService{
 constructor(private readonly db:PrismaService,private readonly throttle:LoginThrottleService){}
 private async owner(db:Tx,userId:string){
  const o=await db.owner.findUnique({where:{userId},select:{id:true,fullName:true}});
  if(!o)throw new ForbiddenException('يجب ربط الحساب بملف مالك لدى الإدارة.');
  return o;
 }
 private async meta(db:Tx,kind:string,id:string):Promise<Json>{
  const rows=await db.$queryRaw<{data:Json}[]>`SELECT "data" FROM "AdminRecord" WHERE "kind"=${kind} AND "entityId"=${id}`;
  return rows[0]?.data??{};
 }
 private async putMeta(db:Tx,kind:string,id:string,data:Json){
  await db.$executeRaw`INSERT INTO "AdminRecord" ("kind","entityId","data","updatedAt") VALUES (${kind},${id},${JSON.stringify(data)}::jsonb,CURRENT_TIMESTAMP) ON CONFLICT ("kind","entityId") DO UPDATE SET "data"="AdminRecord"."data" || EXCLUDED."data","updatedAt"=CURRENT_TIMESTAMP`;
 }
 private async audit(db:Tx,actorId:string,action:string,entityType:string,entityId:string){
  await db.auditLog.create({data:{actorId,action,entityType,entityId,outcome:'SUCCESS'}});
 }
 private async adminNotice(db:Tx,title:string,body:string){
  const admins=await db.user.findMany({where:{role:Role.ADMIN,status:'ACTIVE'},select:{id:true}});
  if(admins.length)await db.managementNotice.createMany({data:admins.map(a=>({recipientId:a.id,title,body}))});
 }
 private async unit(db:Tx,ownerId:string,id:string){
  const unit=await db.unit.findFirst({where:{id,ownerId},select:{id:true,number:true,building:true,block:true}});
  if(!unit)throw new BadRequestException('الوحدة غير مرتبطة بحسابك.');return unit;
 }
 private async attachments(db:Tx,userId:string,ids:string[]=[]){
  const unique=[...new Set(ids)];
  if(unique.length!==ids.length)throw new BadRequestException('مرفقات مكررة.');
  const files=unique.length?await db.mediaAsset.findMany({where:{id:{in:unique},uploadedById:userId,mimeType:{in:['image/jpeg','image/png','image/webp','application/pdf']}},select:{id:true,originalName:true,mimeType:true}}):[];
  if(files.length!==unique.length)throw new BadRequestException('مرفق غير صالح أو غير تابع لحسابك.');
  return files.map(f=>({...f,url:'/media/'+f.id}));
 }
 async activate(d:ActivateOwnerDto,ip:string){
  const email=d.email.trim().toLowerCase(), key='owner-activation:'+digest(email), ipKey='owner-activation-ip:'+digest(ip||'unknown');
  const mismatch='تعذر تفعيل الحساب. راجع الاسم والرقم القومي والهاتف والبريد ورمز التفعيل مع إدارة سايرين.';
  if(this.throttle.isBlocked(key)||this.throttle.isBlocked(ipKey))throw new UnauthorizedException('محاولات كثيرة. حاول لاحقًا أو تواصل مع الإدارة.');
  if(Buffer.byteLength(d.password)>72||Buffer.byteLength(d.activationCode)>72||d.password===d.activationCode)throw new BadRequestException('اختر كلمة مرور جديدة مختلفة (8–72 بايت).');
  try{
   const result=await this.db.$transaction(async tx=>{
    const user=await tx.user.findFirst({where:{email:{equals:email,mode:'insensitive'},role:Role.OWNER},include:{owner:{select:{id:true,fullName:true}}}});
    const secretOK=await bcrypt.compare(d.activationCode,user?.password??dummy);
    if(!user?.owner||!secretOK||user.status!=='ACTIVE'||!user.mustChangePassword)throw new UnauthorizedException(mismatch);
    const meta=await this.meta(tx,'owners',user.owner.id);
    if(typeof meta.nationalId!=='string'||!meta.nationalId.trim()||!user.phone||
      normalizeIdentity(meta.nationalId)!==normalizeIdentity(d.nationalId)||
      normalizePhone(user.phone)!==normalizePhone(d.phone)||
      normalizeName(user.owner.fullName)!==normalizeName(d.fullName))throw new UnauthorizedException(mismatch);
    const password=await bcrypt.hash(d.password,12);
    const updated=await tx.user.updateMany({where:{id:user.id,password:user.password,mustChangePassword:true,status:'ACTIVE',role:Role.OWNER},data:{password,mustChangePassword:false}});
    if(updated.count!==1)throw new UnauthorizedException(mismatch);
    await tx.session.updateMany({where:{userId:user.id,revokedAt:null},data:{revokedAt:new Date()}});
    await this.audit(tx,user.id,'mobile.owner.activate','User',user.id);
    return {success:true};
   },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable,timeout:15000});
   this.throttle.recordSuccess(key);return result;
  }catch(e){this.throttle.recordFailure(key);this.throttle.recordFailure(ipKey);if(e instanceof UnauthorizedException)throw e;if(e instanceof Prisma.PrismaClientKnownRequestError&&e.code==='P2034')throw new UnauthorizedException(mismatch);throw e;}
 }
 private async existing(db:Tx,scope:string,key:string){return (await db.idempotencyKey.findUnique({where:{scope_key:{scope,key}}}))?.resultId;}
 private async remember(db:Tx,scope:string,key:string,resultId:string){await db.idempotencyKey.create({data:{scope,key,resultId}});}
 async profile(userId:string){
  const o=await this.owner(this.db,userId);
  const user=await this.db.user.findUniqueOrThrow({where:{id:userId},select:{email:true,phone:true,status:true}});
  const meta=await this.meta(this.db,'owners',o.id);
  const units=await this.db.unit.findMany({where:{ownerId:o.id},select:{id:true,number:true,building:true,block:true,type:true}});
  const code=await this.db.adminRecord.findUnique({where:{kind_entityId:{kind:'owners',entityId:o.id}},select:{code:true}});
  return {fullName:o.fullName,...user,ownerCode:code?.code,nationality:meta.nationality,units};
 }
 /** All records are filtered by session owner. Only mobile-visible metadata is projected. */
 async requests(userId:string){
  const o=await this.owner(this.db,userId);
  const rows=await this.db.serviceRequest.findMany({where:{ownerId:o.id},include:{serviceType:true,task:{include:{unit:true,worker:{select:{fullName:true,specialty:true}}}}},orderBy:{scheduledAt:'desc'},take:200});
  return Promise.all(rows.map(async r=>{const m=await this.meta(this.db,'services',r.id);return {...r,unitId:r.task?.unitId??m.unitId,unitNumber:r.task?.unit.number??m.unitNumber,description:m.description,priority:m.priority,attachments:m.attachments??[],ownerReview:m.ownerReview};}));
 }
 async createRequest(userId:string,d:MobileRequestDto){
  const scope='mobile.request:'+userId;
  return this.db.$transaction(async tx=>{
   const o=await this.owner(tx,userId),existing=await this.existing(tx,scope,d.requestKey);
   if(existing)return tx.serviceRequest.findFirstOrThrow({where:{id:existing,ownerId:o.id}});
   if(d.description.trim().length<3)throw new BadRequestException('وصف الطلب مطلوب.');
   const unit=await this.unit(tx,o.id,d.unitId);
   const type=await tx.serviceType.findFirst({where:{id:d.serviceTypeId,active:true}});
   if(!type)throw new BadRequestException('هذه الخدمة غير متاحة.');
   const scheduledAt=new Date(d.scheduledAt);
   if(scheduledAt.getTime()<Date.now()-60000)throw new BadRequestException('اختر موعدًا مستقبليًا.');
   const attachments=await this.attachments(tx,userId,d.attachmentIds);
   const r=await tx.serviceRequest.create({data:{ownerId:o.id,serviceTypeId:type.id,scheduledAt,status:'PENDING'}});
   await this.putMeta(tx,'services',r.id,{unitId:unit.id,unitNumber:unit.number,description:d.description.trim(),priority:d.priority,attachments});
   await this.remember(tx,scope,d.requestKey,r.id);await this.adminNotice(tx,'طلب خدمة جديد',type.name+' - '+o.fullName);await this.audit(tx,userId,'mobile.request.create','ServiceRequest',r.id);return r;
  },{isolationLevel:'Serializable'});
 }
 async review(userId:string,id:string,d:MobileReviewDto){
  return this.db.$transaction(async tx=>{
   const o=await this.owner(tx,userId);
   const task=await tx.task.findFirst({where:{id,serviceRequest:{ownerId:o.id}},include:{serviceRequest:true}});
   if(!task)throw new NotFoundException('المهمة غير موجودة.');
   if(!task.endedAt||task.approvalStatus!=='APPROVED'||task.serviceRequest.status!=='COMPLETED')throw new BadRequestException('يمكن التقييم بعد اعتماد إتمام المهمة.');
   if(task.ownerConfirmed)return {success:true,rating:task.ownerRating,alreadyRated:true};
   const r=await tx.task.updateMany({where:{id,ownerConfirmed:false,approvalStatus:'APPROVED'},data:{ownerConfirmed:true,ownerRating:d.rating,confirmedTime:new Date()}});
   if(!r.count)throw new ConflictException('تم تسجيل تقييم سابق.');
   await this.putMeta(tx,'services',task.serviceRequestId,{ownerReview:d.comment?.trim()??''});
   await this.audit(tx,userId,'mobile.task.review','Task',id);return {success:true,rating:d.rating};
  },{isolationLevel:'Serializable'});
 }
 async complaints(userId:string){
  const o=await this.owner(this.db,userId);
  const rows=await this.db.complaint.findMany({where:{ownerId:o.id},orderBy:{createdAt:'desc'},take:200});
  return Promise.all(rows.map(async r=>{const m=await this.meta(this.db,'complaints',r.id);return {...r,direction:m.direction??'FROM_OWNER',severity:m.severity,category:m.category,unitNumber:m.unitNumber,attachments:m.attachments??[]};}));
 }
 async createComplaint(userId:string,d:MobileComplaintDto){
  const scope='mobile.complaint:'+userId;
  return this.db.$transaction(async tx=>{
   const o=await this.owner(tx,userId),existing=await this.existing(tx,scope,d.requestKey);
   if(existing)return tx.complaint.findFirstOrThrow({where:{id:existing,ownerId:o.id}});
   if(d.subject.trim().length<3||d.description.trim().length<3)throw new BadRequestException('عنوان الشكوى والتفاصيل مطلوبان.');
   const unit=d.unitId?await this.unit(tx,o.id,d.unitId):null;
   const attachments=await this.attachments(tx,userId,d.attachmentIds);
   const r=await tx.complaint.create({data:{ownerId:o.id,subject:d.subject.trim(),description:d.description.trim(),status:'OPEN'}});
   await this.putMeta(tx,'complaints',r.id,{direction:'FROM_OWNER',severity:d.severity,category:d.category,unitId:unit?.id??null,unitNumber:unit?.number??null,attachments});
   await this.remember(tx,scope,d.requestKey,r.id);await this.adminNotice(tx,'شكوى جديدة',d.subject.trim());await this.audit(tx,userId,'mobile.complaint.create','Complaint',r.id);return r;
  },{isolationLevel:'Serializable'});
 }
 async invites(userId:string){
  const o=await this.owner(this.db,userId);
  const rows=await this.db.qrInvite.findMany({where:{ownerId:o.id},include:{visitorLog:true},orderBy:{validFrom:'desc'},take:200});
  return Promise.all(rows.map(async r=>{const m=await this.meta(this.db,'invitations',r.id);return {...r,status:r.status==='PENDING'&&r.validTo<new Date()?'EXPIRED':r.status,unitId:m.unitId,unitNumber:m.unitNumber,guestPhone:m.guestPhone,plateNumber:m.plateNumber,purpose:m.purpose};}));
 }
 async createInvite(userId:string,d:MobileInviteDto){
  const scope='mobile.invite:'+userId;
  return this.db.$transaction(async tx=>{
   const o=await this.owner(tx,userId),existing=await this.existing(tx,scope,d.requestKey);
   if(existing){const r=await tx.qrInvite.findFirstOrThrow({where:{id:existing,ownerId:o.id}});return {...r,...await this.meta(tx,'invitations',r.id)};}
   if(d.guestName.trim().length<2)throw new BadRequestException('اسم الزائر مطلوب.');
   const unit=await this.unit(tx,o.id,d.unitId);
   const validFrom=new Date(d.validFrom),validTo=new Date(d.validTo);
   if(+validTo-+validFrom<60000||validTo<=new Date()||+validFrom<Date.now()-60000||+validTo-+validFrom>7*86400000)throw new BadRequestException('اختر فترة صلاحية مستقبلية، من دقيقة إلى 7 أيام.');
   const r=await tx.qrInvite.create({data:{ownerId:o.id,guestName:d.guestName.trim(),maxGuests:d.maxGuests,validFrom,validTo}});
   const meta={unitId:unit.id,unitNumber:unit.number,guestPhone:d.guestPhone?.trim(),plateNumber:d.plateNumber?.trim(),purpose:d.purpose?.trim()};
   await this.putMeta(tx,'invitations',r.id,meta);await this.remember(tx,scope,d.requestKey,r.id);await this.audit(tx,userId,'mobile.invite.create','QrInvite',r.id);
   return {...r,...meta};
  },{isolationLevel:'Serializable'});
 }
 async cancelInvite(userId:string,id:string){
  return this.db.$transaction(async tx=>{
   const o=await this.owner(tx,userId);const r=await tx.qrInvite.updateMany({where:{id,ownerId:o.id,status:'PENDING',validTo:{gt:new Date()}},data:{status:'CANCELLED'}});
   if(!r.count)throw new ConflictException('الدعوة غير متاحة للإلغاء.');
   await this.audit(tx,userId,'mobile.invite.cancel','QrInvite',id);return {success:true};
  });
 }
}
