import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { definitions, Field, labels } from './control.config';

type Row=Record<string,any>;
type DB=Prisma.TransactionClient;
const account={id:true,email:true,phone:true,status:true,createdAt:true,role:true} as const;
const sum=(xs:number[])=>xs.reduce((a,b)=>a+b,0);
const average=(xs:number[])=>xs.length?Math.round(sum(xs)/xs.length*10)/10:null;
const str=(v:unknown)=>String(v??'').trim();
@Injectable()
export class ControlService {
 constructor(private readonly db:PrismaService){}
 definition(kind:string){const d=definitions[kind];if(!Object.prototype.hasOwnProperty.call(definitions,kind)||!d)throw new NotFoundException('Unknown resource');return d;}
 async meta(db:DB,kind:string):Promise<Map<string,Row>>{
  const r=await db.$queryRaw<{entityId:string;code:string|null;data:Row}[]>`SELECT "entityId","code","data" FROM "AdminRecord" WHERE "kind"=${kind}`;
  return new Map(r.map(x=>[x.entityId,{...x.data,code:x.code??undefined}]));
 }
 async list(kind:string,actor:string){
  const definition=this.definition(kind), db=this.db;
  const metas=await this.meta(db,kind);
  let rows:Row[]=[];
  const today=new Date();
  const person=(r:any)=>{const {user,...rest}=r;return {...rest,email:user.email,phone:user.phone??rest.phone,accountStatus:user.status,accountCreatedAt:user.createdAt};};
  switch(kind){
   case 'owners': rows=(await db.owner.findMany({include:{user:{select:account},units:true,payments:true,_count:{select:{household:true,vehicles:true,serviceRequests:true,complaints:true}}},orderBy:{fullName:'asc'}})).map(r=>({...person(r),unitNumbers:r.units.map(u=>[u.building,u.number].filter(Boolean).join(' / ')).join(', '),overdueAmount:sum(r.payments.filter(p=>p.status==='OVERDUE').map(p=>p.amount))}));break;
   case 'workers': rows=(await db.worker.findMany({include:{user:{select:account},tasks:{include:{serviceRequest:{select:{status:true}}}},attendance:{where:{checkOutAt:null}}},orderBy:{fullName:'asc'}})).map(r=>({...person(r),completedTasks:r.tasks.filter(t=>t.serviceRequest.status==='COMPLETED').length,rating:average(r.tasks.flatMap(t=>t.ownerRating==null?[]:[t.ownerRating])),onDuty:r.attendance.length>0}));break;
   case 'security-staff': rows=(await db.securityStaff.findMany({include:{user:{select:account},shifts:{orderBy:{startedAt:'desc'}},patrols:{include:{visits:{include:{checkpoint:true}}},orderBy:{startedAt:'desc'}},_count:{select:{patrols:true}}},orderBy:{fullName:'asc'}})).map(r=>({...person(r),onDuty:r.shifts.some(s=>!s.endedAt)}));break;
   case 'units': rows=(await db.unit.findMany({include:{owner:{select:{fullName:true}},ownership:{include:{owner:{select:{fullName:true}}},orderBy:{validFrom:'desc'}}},orderBy:[{block:'asc'},{building:'asc'},{number:'asc'}]})).map(r=>({...r,ownerName:r.owner?.fullName??null,occupancy:r.ownerId?'OWNED':'VACANT'}));break;
   case 'catalog': rows=(await db.serviceType.findMany({include:{requests:{select:{status:true,task:{select:{ownerRating:true,startedAt:true,endedAt:true}}}}},orderBy:{name:'asc'}})).map((r:any)=>({...r,availability:r.active===false?'INACTIVE':'ACTIVE',requests:r.requests.length,completed:r.requests.filter((x:any)=>x.status==='COMPLETED').length,rating:average(r.requests.flatMap((x:any)=>x.task?.ownerRating==null?[]:[x.task.ownerRating])),averageHours:average(r.requests.flatMap((x:any)=>x.task?.startedAt&&x.task?.endedAt?[(+x.task.endedAt-+x.task.startedAt)/3600000]:[]))}));break;
   case 'services': case 'tasks':{
    const [owners,workers,requests,serviceMeta]=await Promise.all([this.meta(db,'owners'),this.meta(db,'workers'),db.serviceRequest.findMany({include:{owner:{select:{fullName:true}},serviceType:true,task:{include:{unit:true,worker:{select:{fullName:true}}}}},orderBy:{scheduledAt:'desc'}}),this.meta(db,'services')]);
    rows=requests.filter(r=>kind==='services'||r.task).map(r=>{const t=r.task;const data=serviceMeta.get(r.id)??{};const target=data.unitId;const d=data.deadline?new Date(data.deadline):r.scheduledAt;const delayed=!['COMPLETED','CANCELLED'].includes(r.status)&&d<today;return {...data,...r,...(kind==='tasks'?t:{}),id:kind==='tasks'?t!.id:r.id,requestId:r.id,unitId:t?.unitId??target,unitNumber:t?.unit.number??data.unitNumber??null,ownerName:r.owner.fullName,ownerCode:owners.get(r.ownerId)?.code,workerName:t?.worker.fullName,workerCode:t?workers.get(t.workerId)?.code:null,serviceName:r.serviceType.name,status:r.status,delayed,approvalStatus:t?.approvalStatus,startedAt:t?.startedAt,endedAt:t?.endedAt,ownerRating:t?.ownerRating,beforePhotoUrl:t?.beforePhotoUrl,afterPhotoUrl:t?.afterPhotoUrl,workerReport:t?.notes,supervisorNotes:t?.supervisorNotes};});break;
   }
   case 'facilities': rows=(await db.resortFacility.findMany({include:{_count:{select:{bookings:true}}},orderBy:{name:'asc'}})).map(r=>({...r,availability:r.active?'ACTIVE':'INACTIVE',bookings:r._count.bookings}));break;
   case 'bookings': rows=(await db.facilityBooking.findMany({include:{facility:true,owner:{select:{fullName:true}}},orderBy:{startsAt:'desc'}})).map(r=>({...r,facilityName:r.facility.name,ownerName:r.owner.fullName}));break;
   case 'invitations': rows=(await db.qrInvite.findMany({include:{owner:{select:{fullName:true,user:{select:{phone:true,email:true}},units:true}},visitorLog:true},orderBy:{validFrom:'desc'}})).map(r=>({...r,ownerName:r.owner.fullName,ownerPhone:r.owner.user.phone,unitNumbers:r.owner.units.map(u=>u.number).join(', '),plateNumber:r.visitorLog?.plateNumber,enteredAt:r.visitorLog?.enteredAt,exitedAt:r.visitorLog?.exitedAt,status:r.status==='PENDING'&&r.validTo<today?'EXPIRED':r.status}));break;
   case 'visitors': rows=(await db.visitorLog.findMany({include:{unit:true},orderBy:{enteredAt:'desc'}})).map(r=>({...r,unitNumber:r.unit?.number}));break;
   case 'incidents': rows=await db.incident.findMany({include:{reportedByUser:{select:{email:true,role:true}}},orderBy:{createdAt:'desc'}});break;
   case 'emergencies': rows=await db.emergencyReport.findMany({include:{reporter:{select:{email:true,role:true}},responder:{select:{email:true,role:true}}},orderBy:{createdAt:'desc'}});break;
   case 'announcements': rows=await db.announcement.findMany({orderBy:{publishedAt:'desc'}});break;
   case 'community': rows=(await db.communityPost.findMany({include:{owner:{select:{fullName:true}},comments:true},orderBy:{createdAt:'desc'}})).map((r:any)=>({...r,ownerName:r.owner.fullName,visibility:r.hidden?'HIDDEN':'VISIBLE',commentCount:r.comments.length}));break;
   case 'complaints': rows=(await db.complaint.findMany({include:{owner:{select:{fullName:true}}},orderBy:{createdAt:'desc'}})).map(r=>({...r,ownerName:r.owner.fullName}));break;
   case 'appointments': rows=(await db.appointment.findMany({include:{owner:{select:{fullName:true}}},orderBy:{requestedAt:'desc'}})).map(r=>({...r,ownerName:r.owner.fullName}));break;
   case 'payments': rows=(await db.payment.findMany({include:{owner:{select:{fullName:true}}},orderBy:{dueDate:'desc'}})).map(r=>({...r,ownerName:r.owner.fullName}));break;
   case 'attendance': rows=(await db.attendance.findMany({include:{worker:{select:{fullName:true}}},orderBy:{checkInAt:'desc'}})).map(r=>({...r,workerName:r.worker.fullName}));break;
   case 'patrols': rows=(await db.securityPatrol.findMany({include:{security:{select:{fullName:true}},visits:{include:{checkpoint:true}}},orderBy:{startedAt:'desc'}})).map(r=>({...r,securityName:r.security.fullName,visitCount:r.visits.length}));break;
   case 'audit': rows=(await db.auditLog.findMany({include:{actor:{select:{email:true}}},orderBy:{occurredAt:'desc'},take:1000})).map(r=>({...r,actorEmail:r.actor?.email}));break;
   case 'messages': rows=(await db.managementMessage.findMany({where:{OR:[{senderId:actor},{recipientId:actor}]},include:{sender:{select:{email:true}},recipient:{select:{email:true}}},orderBy:{createdAt:'desc'}})).map(r=>({...r,senderEmail:r.sender.email,recipientEmail:r.recipient.email}));break;
   case 'transportation': rows=await db.busRoute.findMany();break;
   case 'notifications': rows=await db.managementNotice.findMany({where:{recipientId:actor},orderBy:{createdAt:'desc'}});break;
   case 'accounts': rows=await db.user.findMany({select:account,orderBy:{createdAt:'desc'}});break;
  }
  return {definition,labels,rows:rows.map(r=>kind==='services'||kind==='tasks'?r:{...r,...metas.get(r.id)}),limited:kind==='audit'&&rows.length===1000};
 }
 private async entityExists(db:DB,kind:string,id:string){
  switch(kind){case 'owners':return db.owner.count({where:{id}});case 'workers':return db.worker.count({where:{id}});case 'security-staff':return db.securityStaff.count({where:{id}});case 'units':return db.unit.count({where:{id}});case 'catalog':return db.serviceType.count({where:{id}});case 'facilities':return db.resortFacility.count({where:{id}});case 'bookings':return db.facilityBooking.count({where:{id}});case 'incidents':return db.incident.count({where:{id}});case 'community':return db.communityPost.count({where:{id}});case 'complaints':return db.complaint.count({where:{id}});case 'appointments':return db.appointment.count({where:{id}});case 'announcements':return db.announcement.count({where:{id}});case 'invitations':return db.qrInvite.count({where:{id}});case 'payments':return db.payment.count({where:{id}});default:return 0;}
 }
 /** Imports may reference records by their business identifiers (reference number, email, unit number, name) instead of database IDs. */
 private async resolveRef(db:DB,kind:string,value:string):Promise<string|null>{
  if(await this.entityExists(db,kind,value))return value;
  const code=await db.$queryRaw<{entityId:string}[]>`SELECT "entityId" FROM "AdminRecord" WHERE "kind"=${kind} AND lower("code")=lower(${value})`;
  if(code.length===1)return code[0].entityId;
  const one=(rows:{id:string}[])=>rows.length===1?rows[0].id:null;
  switch(kind){
   case 'owners':return one(await db.owner.findMany({where:{OR:[{user:{email:{equals:value,mode:'insensitive'}}},{user:{phone:value}}]},select:{id:true},take:2}));
   case 'workers':return one(await db.worker.findMany({where:{OR:[{user:{email:{equals:value,mode:'insensitive'}}},{phone:value}]},select:{id:true},take:2}));
   case 'units':return one(await db.unit.findMany({where:{number:{equals:value,mode:'insensitive'}},select:{id:true},take:2}));
   case 'catalog':return one(await db.serviceType.findMany({where:{name:{equals:value,mode:'insensitive'}},select:{id:true},take:2}));
   case 'facilities':return one(await db.resortFacility.findMany({where:{name:{equals:value,mode:'insensitive'}},select:{id:true},take:2}));
   default:return null;
  }
 }
 private validateField(field:Field,value:unknown):any{
  if(value===null||value===undefined||value===''){if(field.required)throw new BadRequestException(field.en+' is required');return null;}
  if(typeof value!=='string'&&typeof value!=='number')throw new BadRequestException('Invalid '+field.en);
  const v=str(value);if(!v&&field.required)throw new BadRequestException(field.en+' is required');
  if(v.length> (field.type==='textarea'?10000:field.type==='password'?72:250))throw new BadRequestException(field.en+' is too long');
  if(field.type==='number'){const n=Number(v);if(!Number.isFinite(n)||(field.min!=null&&n<field.min)||(field.max!=null&&n>field.max))throw new BadRequestException('Invalid '+field.en);return n;}
  if(field.type==='email'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))throw new BadRequestException('Invalid email');
  if(field.type==='password'&&(v.length<8||Buffer.byteLength(v)>72))throw new BadRequestException('Password must be 8-72 bytes');
  if(field.type==='select'&&!field.options?.includes(v))throw new BadRequestException('Invalid '+field.en);
  if((field.type==='date'||field.type==='datetime-local')&&(!Number.isFinite(+new Date(v))||!/^\d{4}-\d{2}-\d{2}T?/.test(v)))throw new BadRequestException('Invalid '+field.en);
  if(field.key.toLowerCase().endsWith('phone')&&!/^\+?[0-9]{8,15}$/.test(v))throw new BadRequestException('Invalid phone number');
  return field.type==='email'?v.toLowerCase():v;
 }
 private async validate(db:DB,kind:string,input:Row,id?:string){
  const def=this.definition(kind);if(id?!def.edit:!def.create)throw new BadRequestException('This record uses its dedicated workflow');
  if(!input||typeof input!=='object'||Array.isArray(input))throw new BadRequestException('Invalid record');
  const out:Row={};
  for(const field of def.fields){
   if(id&&field.createOnly)continue;
   out[field.key]=this.validateField(field,input[field.key]);
   if(field.type==='file'&&out[field.key]){
    const path=String(out[field.key]);
    const previous=!id?null:kind==='owners'&&!field.meta?(await db.owner.findUnique({where:{id},select:{idPhotoUrl:true,contractUrl:true}}) as Row|null)?.[field.key]:(await this.meta(db,kind)).get(id)?.[field.key];
    const unchanged=previous===path;
    if(!unchanged&&(!/^\/media\/[a-zA-Z0-9_-]+$/.test(path)||!await db.mediaAsset.count({where:{id:path.slice(7),uploadedBy:{role:'ADMIN'}}})))throw new BadRequestException('Upload a valid administration attachment first');
   }
   if(field.ref&&out[field.key]){const resolved=await this.resolveRef(db,field.ref,String(out[field.key]));if(!resolved)throw new BadRequestException('Unknown '+field.en+': '+out[field.key]+' (use its reference number, email, unit number or name)');out[field.key]=resolved;}
  }
  if(id&&!await this.entityExists(db,kind,id))throw new NotFoundException('Record not found');
  if(out.code){const existing=await db.$queryRaw<{entityId:string}[]>`SELECT "entityId" FROM "AdminRecord" WHERE "kind"=${kind} AND "code"=${out.code}`;if(existing.some(r=>r.entityId!==id))throw new ConflictException('Reference number already exists');}
  if(out.email){
   let userId:string|undefined;
   if(id){if(kind==='owners')userId=(await db.owner.findUnique({where:{id}}))?.userId;else if(kind==='workers')userId=(await db.worker.findUnique({where:{id}}))?.userId;else if(kind==='security-staff')userId=(await db.securityStaff.findUnique({where:{id}}))?.userId;}
   if(await db.user.findFirst({where:{email:{equals:out.email,mode:'insensitive'},...(userId?{id:{not:userId}}:{})},select:{id:true}}))throw new ConflictException('Email already exists');
  }
  if(kind==='units'&&await db.unit.findFirst({where:{number:out.number,block:out.block,building:out.building,...(id?{id:{not:id}}:{})}}))throw new ConflictException('Unit already exists in this building/block');
  if(kind==='services'){
   if(out.workerId&&!out.unitId)throw new BadRequestException('Select a unit when assigning a worker');
   if(out.unitId&&!await db.unit.count({where:{id:out.unitId,ownerId:out.ownerId}}))throw new BadRequestException('Unit must belong to this owner');
   if(out.workerId&&!await db.worker.count({where:{id:out.workerId,status:'ACTIVE',user:{status:'ACTIVE'}}}))throw new BadRequestException('Worker must be active');
   const st=await db.$queryRaw<{active:boolean}[]>`SELECT "active" FROM "ServiceType" WHERE "id"=${out.serviceTypeId}`;if(!st[0]?.active)throw new BadRequestException('Service is inactive');
  }
  if(kind==='bookings'){
   if(+new Date(out.startsAt)>=+new Date(out.endsAt))throw new BadRequestException('End must be after start');
   if(['PENDING','CONFIRMED'].includes(out.status)){
    if(!await db.resortFacility.count({where:{id:out.facilityId,active:true}}))throw new BadRequestException('Facility is inactive');
    if(await db.facilityBooking.count({where:{facilityId:out.facilityId,status:{in:['PENDING','CONFIRMED']},startsAt:{lt:new Date(out.endsAt)},endsAt:{gt:new Date(out.startsAt)},...(id?{id:{not:id}}:{})}}))throw new ConflictException('This time slot overlaps an existing booking');
   }
  }
  if(kind==='complaints'&&out.status==='RESOLVED'&&!out.response)throw new BadRequestException('Resolution is required');
  if(kind==='bookings'&&!id&&+new Date(out.startsAt)<=Date.now())throw new BadRequestException('Reservations must start in the future');
  if(kind==='payments'){
   if(out.status==='PAID'&&!out.paidAt)throw new BadRequestException('Enter the payment date for a paid record');
   if(out.status!=='PAID'&&out.paidAt)throw new BadRequestException('Only paid records can have a payment date');
  }
  if(kind==='catalog'&&await db.serviceType.findFirst({where:{name:{equals:out.name,mode:'insensitive'},...(id?{id:{not:id}}:{})},select:{id:true}}))throw new ConflictException('A service with this name already exists');
  if(kind==='facilities'&&await db.resortFacility.findFirst({where:{name:{equals:out.name,mode:'insensitive'},...(id?{id:{not:id}}:{})},select:{id:true}}))throw new ConflictException('A facility with this name already exists');
  return out;
 }
 private async save(db:DB,kind:string,input:Row,actor:string,id?:string){
  const d=await this.validate(db,kind,input,id);
  const create=!id;
  const entity=async()=>{
   switch(kind){
    case 'owners':case 'workers':case 'security-staff':{
     const role=kind==='owners'?Role.OWNER:kind==='workers'?Role.WORKER:Role.SECURITY;
     if(create){
      const u=await db.user.create({data:{email:d.email,phone:d.phone,role,password:await bcrypt.hash(d.password,12),mustChangePassword:true,status:d.accountStatus??'ACTIVE'}});
      if(kind==='owners')return db.owner.create({data:{fullName:d.fullName,userId:u.id,idPhotoUrl:d.idPhotoUrl,contractUrl:d.contractUrl}});
      if(kind==='workers')return db.worker.create({data:{fullName:d.fullName,userId:u.id,phone:d.phone,specialty:d.specialty,status:d.accountStatus==='SUSPENDED'?'SUSPENDED':'ACTIVE'}});
      return db.securityStaff.create({data:{fullName:d.fullName,userId:u.id}});
     }
     const r=kind==='owners'?await db.owner.update({where:{id},data:{fullName:d.fullName,idPhotoUrl:d.idPhotoUrl,contractUrl:d.contractUrl}}):kind==='workers'?await db.worker.update({where:{id},data:{fullName:d.fullName,phone:d.phone,specialty:d.specialty,...(d.accountStatus?{status:d.accountStatus}:{})}}):await db.securityStaff.update({where:{id},data:{fullName:d.fullName}});
     const old=await db.user.findUniqueOrThrow({where:{id:r.userId}});
     await db.user.update({where:{id:r.userId},data:{email:d.email,phone:d.phone,status:d.accountStatus??old.status}});
     if(old.email!==d.email||d.accountStatus==='SUSPENDED')await db.session.updateMany({where:{userId:r.userId,revokedAt:null},data:{revokedAt:new Date()}});
     return r;
    }
    case 'units':{
     // Nullable owner was added by the accompanying migration; raw writes also work with older generated clients.
     const existing=id?await db.unit.findUniqueOrThrow({where:{id}}):null;
     if(existing&&existing.ownerId!==d.ownerId&&await db.task.count({where:{unitId:existing.id,serviceRequest:{status:{in:['ASSIGNED','IN_PROGRESS']}}}}))throw new ConflictException('Finish active tasks before transferring ownership');
     const data={number:d.number,type:d.type,block:d.block,building:d.building,ownerId:d.ownerId};
     const u=create?await db.unit.create({data}):await db.unit.update({where:{id},data});
     if(!existing||existing.ownerId!==d.ownerId){
      await db.ownership.updateMany({where:{unitId:u.id,validTo:null},data:{validTo:new Date()}});
      if(d.ownerId)await db.ownership.create({data:{unitId:u.id,ownerId:d.ownerId,purchasedAt:d.purchaseDate?new Date(d.purchaseDate):undefined,deliveredAt:d.deliveryDate?new Date(d.deliveryDate):undefined}});
     }
     return u;
    }
    case 'catalog':{const data={name:d.name,category:d.category,description:d.description,active:d.availability==='ACTIVE'};return create?db.serviceType.create({data}):db.serviceType.update({where:{id},data});}
    case 'services':{
     const request=await db.serviceRequest.create({data:{ownerId:d.ownerId,serviceTypeId:d.serviceTypeId,scheduledAt:new Date(d.scheduledAt),status:d.workerId?'ASSIGNED':'PENDING'}});
     if(d.unitId){const unit=await db.unit.findUniqueOrThrow({where:{id:d.unitId}});d.unitNumber=unit.number;}
     if(d.workerId){
      const [worker,owner,service]=await Promise.all([db.worker.findUniqueOrThrow({where:{id:d.workerId}}),db.owner.findUniqueOrThrow({where:{id:d.ownerId}}),db.serviceType.findUniqueOrThrow({where:{id:d.serviceTypeId}})]);
      await db.task.create({data:{serviceRequestId:request.id,workerId:d.workerId,unitId:d.unitId}});
      await db.managementNotice.createMany({data:[{recipientId:worker.userId,title:'مهمة جديدة',body:service.name},{recipientId:owner.userId,title:'تم إسناد طلب الخدمة',body:service.name}]});
     }
     return request;
    }
    case 'bookings':{const data={facilityId:d.facilityId,ownerId:d.ownerId,startsAt:new Date(d.startsAt),endsAt:new Date(d.endsAt),status:d.status};return create?db.facilityBooking.create({data}):db.facilityBooking.update({where:{id},data});}
    case 'facilities':{const data={name:d.name,description:d.description,active:d.availability==='ACTIVE'};return create?db.resortFacility.create({data}):db.resortFacility.update({where:{id},data});}
    case 'announcements':{const data={title:d.title,body:d.body,type:d.type};return create?db.announcement.create({data}):db.announcement.update({where:{id},data});}
    case 'complaints':{const data={ownerId:d.ownerId,subject:d.subject,description:d.description,status:d.status,response:d.response};const c=create?await db.complaint.create({data}):await db.complaint.update({where:{id},data});const owner=await db.owner.findUniqueOrThrow({where:{id:d.ownerId}});await db.managementNotice.create({data:{recipientId:owner.userId,title:'تحديث شكوى',body:d.subject}});return c;}
    case 'appointments':{const data={ownerId:d.ownerId,requestedAt:new Date(d.requestedAt),status:d.status,notes:d.notes};const a=create?await db.appointment.create({data}):await db.appointment.update({where:{id},data});const owner=await db.owner.findUniqueOrThrow({where:{id:d.ownerId}});await db.managementNotice.create({data:{recipientId:owner.userId,title:'تحديث موعد الإدارة',body:d.status}});return a;}
    case 'payments':{const data={ownerId:d.ownerId,amount:d.amount,dueDate:new Date(d.dueDate),status:d.status,paidAt:d.paidAt?new Date(d.paidAt):null};return create?db.payment.create({data}):db.payment.update({where:{id},data});}
    case 'community':return db.communityPost.update({where:{id},data:{hidden:d.visibility==='HIDDEN'}});
    case 'incidents':return db.incident.findUniqueOrThrow({where:{id}});
    case 'invitations':return db.qrInvite.findUniqueOrThrow({where:{id}});
    default:throw new BadRequestException('Read only');
   }
  };
  const r=await entity();
  const meta:Row=Object.fromEntries(this.definition(kind).fields.filter(f=>f.meta&&f.key!=='code').map(f=>[f.key,d[f.key]]));
  if(kind==='services'){meta.unitId=d.unitId;meta.unitNumber=d.unitNumber??null;}
  await db.$executeRaw`INSERT INTO "AdminRecord" ("kind","entityId","code","data","updatedAt") VALUES (${kind},${r.id},${d.code??null},${JSON.stringify(meta)}::jsonb,CURRENT_TIMESTAMP) ON CONFLICT ("kind","entityId") DO UPDATE SET "code"=EXCLUDED."code","data"="AdminRecord"."data" || EXCLUDED."data","updatedAt"=CURRENT_TIMESTAMP`;
  await db.auditLog.create({data:{actorId:actor,action:'control.'+(create?'create':'update'),entityType:kind,entityId:r.id,outcome:'SUCCESS'}});
  return {id:r.id};
 }
 async write(kind:string,input:Row,actor:string,id?:string){return this.db.$transaction(tx=>this.save(tx,kind,input,actor,id),{isolationLevel:Prisma.TransactionIsolationLevel.Serializable,timeout:15000});}
 async preview(kind:string,rows:Row[]){
  if(!Array.isArray(rows)||!rows.length||rows.length>100)throw new BadRequestException('Import 1-100 rows at a time');
  const seen=new Set<string>();
  const errors:{row:number;message:string}[]=[];
  for(let i=0;i<rows.length;i++){
   try{const v=await this.validate(this.db,kind,rows[i]);for(const key of ['code','email']) if(v[key]){const k=key+':'+v[key];if(seen.has(k))throw new BadRequestException('Duplicate '+key+' in file');seen.add(k);}if(kind==='units'){const k=JSON.stringify([v.block,v.building,v.number]);if(seen.has(k))throw new BadRequestException('Duplicate unit in file');seen.add(k);}if(['catalog','facilities'].includes(kind)){const k='name:'+String(v.name).toLowerCase();if(seen.has(k))throw new BadRequestException('Duplicate name in file');seen.add(k);}}
   catch(e){errors.push({row:i+2,message:e instanceof Error?e.message:'Invalid row'});}
  }
  return {count:rows.length,errors,valid:errors.length===0};
 }
 async commit(kind:string,rows:Row[],actor:string){
  const check=await this.preview(kind,rows);if(!check.valid)throw new BadRequestException('Import contains invalid rows; preview again');
  return this.db.$transaction(async tx=>{for(const row of rows)await this.save(tx,kind,row,actor);return {created:rows.length};},{isolationLevel:Prisma.TransactionIsolationLevel.Serializable,timeout:120000});
 }
 async reset(kind:string,id:string,password:string,actor:string){
  if(!['owners','workers','security-staff'].includes(kind))throw new BadRequestException('Invalid profile');
  const value=this.validateField({key:'password',ar:'كلمة المرور',en:'Password',type:'password',required:true},password);
  await this.db.$transaction(async tx=>{
   const record=kind==='owners'?await tx.owner.findUnique({where:{id}}):kind==='workers'?await tx.worker.findUnique({where:{id}}):await tx.securityStaff.findUnique({where:{id}});
   if(!record)throw new NotFoundException();
   await tx.user.update({where:{id:record.userId},data:{password:await bcrypt.hash(value,12),mustChangePassword:true}});
   await tx.session.updateMany({where:{userId:record.userId,revokedAt:null},data:{revokedAt:new Date()}});
   await tx.auditLog.create({data:{actorId:actor,action:'control.reset_password',entityType:kind,entityId:id,outcome:'SUCCESS'}});
  });return {success:true};
 }
 async cancelInvite(id:string,actor:string){
  return this.db.$transaction(async tx=>{const result=await tx.qrInvite.updateMany({where:{id,status:'PENDING'},data:{status:'CANCELLED'}});if(!result.count)throw new ConflictException('Only pending invitations can be cancelled');await tx.auditLog.create({data:{actorId:actor,action:'control.cancel_invite',entityType:'QrInvite',entityId:id,outcome:'SUCCESS'}});return {success:true};});
 }
 async dashboard(){
  const now=new Date(), parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
  const part=(x:string)=>parts.find(p=>p.type===x)?.value??'';
  const day=part('year')+'-'+part('month')+'-'+part('day');
  // Resolve local Cairo boundaries in PostgreSQL, including daylight saving time.
  const [bounds]=await this.db.$queryRaw<{day:Date;month:Date;year:Date}[]>`SELECT (${day}::date::timestamp AT TIME ZONE 'Africa/Cairo') AT TIME ZONE 'UTC' AS day, (date_trunc('month',${day}::date::timestamp) AT TIME ZONE 'Africa/Cairo') AT TIME ZONE 'UTC' AS month, (date_trunc('year',${day}::date::timestamp) AT TIME ZONE 'Africa/Cairo') AT TIME ZONE 'UTC' AS year`;
  const db=this.db;
  const [units,owned,owners,workers,guards,attendance,shifts,requests,review,visitors,complaints,emergencies,incidents,bookings,appointments,paid,overdue,qr,types]=await Promise.all([
   db.unit.count(),db.unit.count({where:{ownerId:{not:null}}}),db.owner.count(),db.worker.count({where:{status:'ACTIVE',user:{status:'ACTIVE'}}}),db.securityStaff.count({where:{user:{status:'ACTIVE'}}}),db.attendance.count({where:{checkOutAt:null,worker:{user:{status:'ACTIVE'},status:'ACTIVE'}}}),db.securityShift.count({where:{endedAt:null,security:{user:{status:'ACTIVE'}}}}),db.serviceRequest.groupBy({by:['status'],_count:{_all:true}}),db.task.count({where:{approvalStatus:'PENDING'}}),db.visitorLog.count({where:{exitedAt:null}}),db.complaint.count({where:{status:{not:'RESOLVED'}}}),db.emergencyReport.count({where:{status:{not:'RESOLVED'}}}),db.incident.count({where:{status:{not:'RESOLVED'}}}),db.facilityBooking.count({where:{status:'PENDING'}}),db.appointment.count({where:{status:'PENDING'}}),db.payment.aggregate({where:{status:'PAID',paidAt:{gte:bounds.month,lte:now}},_sum:{amount:true}}),db.payment.aggregate({where:{status:'OVERDUE'},_sum:{amount:true}}),db.$queryRaw<{day:bigint;month:bigint;year:bigint;unknown:bigint}[]>`SELECT count(*) FILTER (WHERE "createdAt">=${bounds.day} AND "createdAt"<=${now}) AS day,count(*) FILTER (WHERE "createdAt">=${bounds.month} AND "createdAt"<=${now}) AS month,count(*) FILTER (WHERE "createdAt">=${bounds.year} AND "createdAt"<=${now}) AS year,count(*) FILTER (WHERE "createdAt" IS NULL) AS unknown FROM "QrInvite"`,db.serviceType.findMany({select:{name:true,_count:{select:{requests:true}}}})
  ]);
  const byStatus=Object.fromEntries(requests.map(r=>[r.status,r._count._all]));
  const delayed=await db.serviceRequest.count({where:{scheduledAt:{lt:now},status:{in:['PENDING','ASSIGNED','IN_PROGRESS']}}});
  return {updatedAt:now,units,owned,vacant:units-owned,owners,workers,guards,attendance,shifts,byStatus,review,delayed,visitors,complaints,emergencies,incidents,bookings,appointments,paid:paid._sum.amount??0,overdue:overdue._sum.amount??0,qr:Object.fromEntries(Object.entries(qr[0]).map(([k,v])=>[k,Number(v)])),types:types.map(t=>({name:t.name,count:t._count.requests})).sort((a,b)=>b.count-a.count)};
 }
}
