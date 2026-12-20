const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ServicesService } = require('../dist/src/services/services.service');
const { WorkforceService } = require('../dist/src/workforce/workforce.service');
const { MeWorkerService } = require('../dist/src/me/me-worker.service');
const { MeOwnerService } = require('../dist/src/me/me-owner.service');
const { JwtAuthGuard } = require('../dist/src/auth/guards/jwt-auth.guard');
const { ResidentLiveService } = require('../dist/src/resident-live/resident-live.service');

function fixture(){
  const owner = {id:'owner',userId:'account-owner'};
  const worker = {id:'worker',userId:'account-worker',status:'ACTIVE'};
  const request={id:'request',ownerId:owner.id,owner,serviceType:{name:'Maintenance'},status:'PENDING'};
  let task=null;
  const notices=[],auditEntries=[];
  const modelTask=()=>task?{...task,worker,serviceRequest:request}:null;
  const matches=(where)=>(!where.id||where.id===task?.id)&&(!where.approvalStatus||where.approvalStatus===task?.approvalStatus)&&(where.endedAt===undefined||(where.endedAt===null?task.endedAt===null:task.endedAt!==null))&&(where.startedAt===undefined||task.startedAt!==null)&&(where.ownerConfirmed===undefined||where.ownerConfirmed===task.ownerConfirmed);
  const db={
    $transaction:fn=>fn(db),
    serviceRequest:{
      findUnique:async({where})=>where.id===request.id?{...request,task}:null,
      findUniqueOrThrow:async()=>({...request,task}),
      updateMany:async({where,data})=>{if(request.status!==where.status)return {count:0};Object.assign(request,data);return {count:1}},
      update:async({data})=>Object.assign(request,data),
    },
    task:{
      create:async({data})=>{task={id:'task',...data,approvalStatus:'NOT_SUBMITTED',startedAt:null,endedAt:null,ownerConfirmed:false,ownerRating:null};return task},
      findUnique:async({where})=>where.id===task?.id?modelTask():null,
      findUniqueOrThrow:async()=>modelTask(),
      update:async({data})=>Object.assign(task,data),
      updateMany:async({where,data})=>{if(!task||!matches(where))return{count:0};Object.assign(task,data);return {count:1}},
    },
    unit:{findFirst:async({where})=>where.id==='unit'&&where.ownerId===owner.id?{id:'unit'}:null},
    worker:{findFirst:async({where})=>where.id===worker.id?worker:null,findUnique:async({where})=>where.userId===worker.userId?worker:null},
    owner:{findUnique:async({where})=>where.userId===owner.userId?owner:null},
    user:{findMany:async()=>[{id:'admin'}]},
    managementNotice:{createMany:async({data})=>{notices.push(...data);return {count:data.length}}},
    mediaAsset:{findFirst:async({where})=>where.id==='ownphoto'&&where.uploadedById===worker.userId?{id:'ownphoto'}:null}
  };
  const audit={log:async entry=>auditEntries.push(entry)},push={sendToUser:async()=>({sent:0})};
  return {db,request,notices,auditEntries,task:modelTask,services:new ServicesService(db,audit),workforce:new WorkforceService(db,audit,push),meWorker:new MeWorkerService(db),meOwner:new MeOwnerService(db,audit)};
}
test('pending owner request can be dispatched once, executed, approved and rated',async()=>{
  const f=fixture();
  await f.services.assign('request',{unitId:'unit',workerId:'worker'},'admin');
  assert.equal(f.request.status,'ASSIGNED');assert.equal(f.task().workerId,'worker');
  await f.services.assign('request',{unitId:'unit',workerId:'worker'},'admin');assert.equal(f.notices.length,2);
  await f.meWorker.startTask('account-worker','task',{});
  assert.equal(f.request.status,'IN_PROGRESS');
  await f.meWorker.endTask('account-worker','task',{beforePhotoUrl:'/media/ownphoto'});
  assert.equal(f.task().approvalStatus,'PENDING');
  assert.equal(f.request.status,'IN_PROGRESS');
  await assert.rejects(f.meOwner.confirmTask('account-owner','task',5),/Wait for supervisor approval/);
  await f.workforce.reviewTask('task','admin','APPROVED');
  assert.equal(f.request.status,'COMPLETED');
  assert.equal(f.task().approvalStatus,'APPROVED');
  await f.meOwner.confirmTask('account-owner','task',4);
  await f.meOwner.confirmTask('account-owner','task',1);
  assert.equal(f.task().ownerRating,4);
  await assert.rejects(f.workforce.reviewTask('task','admin','REJECTED','wrong'),/not awaiting/);
  assert.ok(f.notices.some(n=>n.recipientId==='account-owner'&&n.title==='تم إنجاز طلب الخدمة'));
});
test('assignment rejects units not owned by the request owner',async()=>{
  const f=fixture();
  await assert.rejects(f.services.assign('request',{unitId:'foreign',workerId:'worker'},'admin'),/does not belong/);
  assert.equal(f.request.status,'PENDING');assert.equal(f.task(),null);
});
test('assignment rejects inactive or missing worker',async()=>{
  const f=fixture();
  await assert.rejects(f.services.assign('request',{unitId:'unit',workerId:'other'},'admin'),/active worker/);
  assert.equal(f.request.status,'PENDING');
});
test('generic status endpoint cannot fake assignment or completion',async()=>{
  const f=fixture();
  await assert.rejects(f.services.updateStatus('request','ASSIGNED','admin'),/domain endpoints|Use assignment/);
  await assert.rejects(f.services.updateStatus('request','COMPLETED','admin'),/Use assignment/);
  assert.equal(f.request.status,'PENDING');
});
test('reject returns task to worker and permits a real resubmission',async()=>{
  const f=fixture();
  await f.services.assign('request',{unitId:'unit',workerId:'worker'},'admin');
  await f.meWorker.startTask('account-worker','task',{});
  await f.meWorker.endTask('account-worker','task',{});
  await assert.rejects(f.workforce.reviewTask('task','admin','REJECTED'),/reason/);
  await f.workforce.reviewTask('task','admin','REJECTED','Please add an explanation');
  assert.equal(f.task().endedAt,null);assert.equal(f.request.status,'IN_PROGRESS');
  await f.meWorker.endTask('account-worker','task',{notes:'Updated'});
  assert.equal(f.task().approvalStatus,'PENDING');
  await f.workforce.reviewTask('task','admin','APPROVED');
  assert.equal(f.request.status,'COMPLETED');
});
test('worker cannot reference another user’s evidence asset', async()=>{
  const f=fixture();
  await f.services.assign('request',{unitId:'unit',workerId:'worker'},'admin');
  await f.meWorker.startTask('account-worker','task',{});
  await assert.rejects(f.meWorker.endTask('account-worker','task',{afterPhotoUrl:'/media/foreign'}),/uploaded by this account/);
  assert.equal(f.task().endedAt,null);
});
test('worker cannot start another worker’s task',async()=>{
  const f=fixture();
  await f.services.assign('request',{unitId:'unit',workerId:'worker'},'admin');
  await assert.rejects(f.meWorker.startTask('someone-else','task',{}),/No worker profile/);
});
test('owner can never rate someone else’s task',async()=>{
  const f=fixture();
  await f.services.assign('request',{unitId:'unit',workerId:'worker'},'admin');
  await assert.rejects(f.meOwner.confirmTask('someone-else','task',5),/No owner profile/);
});
function guardContext(handler='board',controller='ServicesController'){
  const request={headers:{authorization:'Bearer mocked'}};
  return {request,context:{switchToHttp:()=>({getRequest:()=>request}),getHandler:()=>({name:handler}),getClass:()=>({name:controller})}};
}
test('guard rejects suspended users despite otherwise valid JWT',async()=>{
  const {context}=guardContext();const guard=new JwtAuthGuard({verify:()=>({sub:'u',role:'WORKER'})},{getAllAndOverride:()=>false},{user:{findUnique:async()=>({role:'WORKER',status:'SUSPENDED',mustChangePassword:false})}});
  await assert.rejects(guard.canActivate(context),/inactive/);
});
test('guard enforces temporary-password change, while allowing auth setup',async()=>{
  const guard=new JwtAuthGuard({verify:()=>({sub:'u',role:'WORKER'})},{getAllAndOverride:()=>false},{user:{findUnique:async()=>({role:'WORKER',status:'ACTIVE',mustChangePassword:true})}});
  await assert.rejects(guard.canActivate(guardContext().context),/temporary password/);
  assert.equal(await guard.canActivate(guardContext('changePassword','AuthController').context),true);
});
test('resident away watch rejects invalid date range',async()=>{
  const service=new ResidentLiveService({user:{findUnique:async()=>({role:'OWNER',status:'ACTIVE'})},owner:{findUnique:async()=>({id:'owner'})}},{log:async()=>{}});
  await assert.rejects(service.createCase({sub:'o',role:'OWNER'},{kind:'AWAY_WATCH',unitId:'unit',details:'Monitor',startsAt:'2027-01-02T00:00:00Z',endsAt:'2027-01-01T00:00:00Z'}),/valid monitoring period/);
});
test('security check rejects unassigned officer before writing any event',async()=>{
  const db={user:{findUnique:async()=>({role:'SECURITY',status:'ACTIVE'})},$transaction:fn=>fn(db),$queryRaw:async()=>[{id:'case',kind:'AWAY_WATCH',assignedSecurityUserId:'other'}]};
  const service=new ResidentLiveService(db,{log:async()=>{}});
  await assert.rejects(service.check({sub:'guard',role:'SECURITY'},'case',{note:'Checked'}),/Case not found/);
});
