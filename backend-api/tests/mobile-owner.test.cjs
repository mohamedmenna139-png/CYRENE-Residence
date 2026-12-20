const test=require('node:test');
const assert=require('node:assert/strict');
const bcrypt=require('bcryptjs');
const {MobileOwnerService,normalizeName,normalizeIdentity,normalizePhone}=require('../dist/src/mobile-owner/mobile-owner.service.js');
const {LoginThrottleService}=require('../dist/src/common/security/login-throttle.service.js');
const {SecurityService}=require('../dist/src/security/security.service.js');
const future=()=>new Date(Date.now()+3600000).toISOString();
function fixture(){
 const calls=[];
 const tx={
  owner:{findUnique:async()=>({id:'owner-1',fullName:'Test Owner'})},
  user:{findFirst:async()=>({id:'u1',email:'test@example.com',password:await bcrypt.hash('temp-password',4),status:'ACTIVE',mustChangePassword:true,phone:'01012345678',owner:{id:'owner-1',fullName:'Test Owner'}}),updateMany:async()=>{calls.push('password');return {count:1}},findMany:async()=>[]},
  session:{updateMany:async()=>calls.push('revoke')},
  auditLog:{create:async()=>calls.push('audit')},
  $queryRaw:async()=>[{data:{nationalId:'12345678901234'}}],
  $executeRaw:async()=>calls.push('metadata'),
  unit:{findFirst:async({where})=>where.id==='unit-1'&&where.ownerId==='owner-1'?{id:'unit-1',number:'A-12'}:null},
  serviceType:{findFirst:async()=>({id:'svc',name:'Cleaning'})},
  idempotencyKey:{findUnique:async()=>null,create:async()=>calls.push('idempotency')},
  serviceRequest:{create:async()=>{calls.push('request');return {id:'r1'}}},
  task:{findFirst:async()=>null,updateMany:async()=>{calls.push('review');return{count:1}}},
  qrInvite:{create:async()=>{calls.push('invite');return {id:'invite-1'}},updateMany:async()=>({count:0})},
  complaint:{create:async()=>{calls.push('complaint');return{id:'c1'}}},
 };
 tx.$transaction=async fn=>fn(tx);
 return {tx,calls,service:new MobileOwnerService(tx,new LoginThrottleService())};
}
const identity={email:'test@example.com',fullName:'Test Owner',nationalId:'12345678901234',phone:'+20 1012345678',activationCode:'temp-password',password:'new-password-123'};
test('identity normalizes Arabic digits, phone country prefix and whitespace',()=>{
 assert.equal(normalizePhone('+٢٠ ١٠١٢٣٤٥٦٧٨'),'01012345678');assert.equal(normalizeName('  TEST   Owner '),'test owner');assert.equal(normalizeIdentity('١٢٣-٤٥٦'),'123456');
});
test('activation rejects mismatched identity even with the correct temporary password',async()=>{
 const {service,calls}=fixture();await assert.rejects(service.activate({...identity,nationalId:'wrong'},'ip'),e=>e.getStatus()===401);assert.deepEqual(calls,[]);
});
test('activation with matching identity replaces password and revokes sessions',async()=>{
 const {service,calls}=fixture();assert.deepEqual(await service.activate(identity,'ip'),{success:true});assert.deepEqual(calls,['password','revoke','audit']);
});
test('maintenance cannot use another owner unit',async()=>{
 const {service,calls}=fixture();await assert.rejects(service.createRequest('u1',{unitId:'other',serviceTypeId:'svc',description:'Broken light',scheduledAt:future(),priority:'NORMAL',requestKey:'request-key'}),e=>e.getStatus()===400);assert.deepEqual(calls,[]);
});
test('maintenance creates real request and metadata atomically',async()=>{
 const {service,calls}=fixture();await service.createRequest('u1',{unitId:'unit-1',serviceTypeId:'svc',description:'Broken light',scheduledAt:future(),priority:'NORMAL',requestKey:'request-key'});assert.deepEqual(calls,['request','metadata','idempotency','audit']);
});
test('review denies missing or foreign task',async()=>{
 const {service,calls}=fixture();await assert.rejects(service.review('u1','other',{rating:5}),e=>e.getStatus()===404);assert.deepEqual(calls,[]);
});
test('review requires admin approval and completed request',async()=>{
 const {service,tx,calls}=fixture();tx.task.findFirst=async()=>({id:'t',endedAt:new Date(),approvalStatus:'SUBMITTED',serviceRequest:{status:'IN_PROGRESS'}});await assert.rejects(service.review('u1','t',{rating:5}),e=>e.getStatus()===400);assert.deepEqual(calls,[]);
});
test('review records owner rating and comment',async()=>{
 const {service,tx,calls}=fixture();tx.task.findFirst=async()=>({id:'t',serviceRequestId:'r',endedAt:new Date(),approvalStatus:'APPROVED',serviceRequest:{status:'COMPLETED'},ownerConfirmed:false});await service.review('u1','t',{rating:4,comment:'good'});assert.deepEqual(calls,['review','metadata','audit']);
});
test('invite refuses end time before start',async()=>{
 const {service,calls}=fixture();await assert.rejects(service.createInvite('u1',{unitId:'unit-1',guestName:'Guest',validFrom:future(),validTo:new Date().toISOString(),maxGuests:1,requestKey:'invite-key'}),e=>e.getStatus()===400);assert.deepEqual(calls,[]);
});
test('invite generates database record with selected unit metadata',async()=>{
 const {service,calls}=fixture();const r=await service.createInvite('u1',{unitId:'unit-1',guestName:'Guest',validFrom:future(),validTo:new Date(Date.now()+7200000).toISOString(),maxGuests:2,requestKey:'invite-key'});assert.equal(r.id,'invite-1');assert.equal(r.unitNumber,'A-12');assert.deepEqual(calls,['invite','metadata','idempotency','audit']);
});
test('complaint creates owner scoped record plus category metadata',async()=>{
 const {service,calls}=fixture();await service.createComplaint('u1',{unitId:'unit-1',subject:'Noise',description:'Noise in hall',category:'NOISE',severity:'MEDIUM',requestKey:'complaint-key'});assert.deepEqual(calls,['complaint','metadata','idempotency','audit']);
});
test('cancel refuses foreign, used or expired invitation',async()=>{
 const {service}=fixture();await assert.rejects(service.cancelInvite('u1','other'),e=>e.getStatus()===409);
});
test('security uses the selected unit and consumes QR together with the visitor log',async()=>{
 const calls=[];const invite={id:'q',ownerId:'owner-1',guestName:'Guest',status:'PENDING',validFrom:new Date(Date.now()-60000),validTo:new Date(Date.now()+60000)};
 const tx={$queryRaw:async()=>[{data:{unitId:'unit-1',plateNumber:'ABC'}}],unit:{findFirst:async({where})=>where.id==='unit-1'?{id:'unit-1'}:null},qrInvite:{updateMany:async()=>{calls.push('consume');return{count:1}}},visitorLog:{create:async({data})=>{calls.push('visitor');return data}}};
 const db={qrInvite:{findUnique:async()=>invite},$transaction:async fn=>fn(tx)};
 const s=new SecurityService(db,{log:async()=>calls.push('audit')},{});
 const r=await s.verifyQrInvite('q','guard',{});assert.equal(r.visitorLog.unitId,'unit-1');assert.equal(r.visitorLog.plateNumber,'ABC');assert.deepEqual(calls,['consume','visitor','audit']);
});
test('scanner rejects different unit before consuming QR',async()=>{
 const calls=[];const invite={ownerId:'o',status:'PENDING',validFrom:new Date(Date.now()-60000),validTo:new Date(Date.now()+60000)};
 const tx={$queryRaw:async()=>[{data:{unitId:'selected'}}],qrInvite:{updateMany:async()=>{calls.push('consume');return{count:1}}}};
 const s=new SecurityService({qrInvite:{findUnique:async()=>invite},$transaction:async fn=>fn(tx)},{log:async()=>{}},{});
 await assert.rejects(s.verifyQrInvite('q','guard',{unitId:'different'}),e=>e.getStatus()===400);assert.deepEqual(calls,[]);
});
test('Nest controller registers the exact mobile routes used by Flutter',async()=>{
 const {NestFactory}=require('@nestjs/core');
 const {Module}=require('@nestjs/common');
 const {MobileOwnerController}=require('../dist/src/mobile-owner/mobile-owner.controller.js');
 class TestModule {}
 const fake={requests:()=>[{id:'request-test'}],createInvite:()=>({id:'invite-test'}),complaints:()=>[],profile:()=>({fullName:'Test Owner'})};
 Module({controllers:[MobileOwnerController],providers:[{provide:MobileOwnerService,useValue:fake}]})(TestModule);
 const app=await NestFactory.create(TestModule,{logger:false});
 // Identity is supplied only in this mocked HTTP test, not in production.
 app.use((req,res,next)=>{req.user={sub:'u1',role:'OWNER'};next()});
 await app.listen(0,'127.0.0.1');
 try{
  const base=await app.getUrl();
  const status=await fetch(base+'/mobile/owner/status');assert.equal(status.status,200);assert.equal((await status.json()).version,'4.1.1');
  const requests=await fetch(base+'/mobile/owner/requests');assert.equal(requests.status,200);assert.equal((await requests.json())[0].id,'request-test');
  const invite=await fetch(base+'/mobile/owner/invites',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});assert.equal(invite.status,201);assert.equal((await invite.json()).id,'invite-test');
 }finally{await app.close()}
});
