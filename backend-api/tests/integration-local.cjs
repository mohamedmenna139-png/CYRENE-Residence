// This creates test records. Use an isolated restored database, never production.
const assert = require("node:assert/strict");
const {randomUUID} = require("node:crypto");
const base=process.env.CYRENE_TEST_URL ?? "http://localhost:4000";
if (!["localhost","127.0.0.1","::1","[::1]"].includes(new URL(base).hostname) || process.env.CYRENE_TEST_CONFIRM!=="TEST_DATABASE_ONLY") {
  console.error("Refused: local test server and CYRENE_TEST_CONFIRM=TEST_DATABASE_ONLY are required.");
  process.exit(1);
}
async function call(token,method,path,body,expected,headers={}){
  const r=await fetch(base+path,{method,headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});
  const data=await r.json().catch(()=>null);
  if(expected!==undefined){assert.equal(r.status,expected,path);return data;}
  if(!r.ok)throw Error(method+" "+path+" failed (HTTP "+r.status+")");
  return data;
}
async function login(role){
  const email=process.env["CYRENE_TEST_"+role+"_EMAIL"];
  const password=process.env["CYRENE_TEST_"+role+"_PASSWORD"];
  if(!email||!password)throw Error("Missing test credentials for "+role);
  const data=await call(null,"POST","/auth/login",{email,password});
  assert.equal(data.user.role,role);
  assert.equal(data.mustChangePassword,false,"Change temporary password first");
  return data.accessToken;
}
(async()=>{
  const admin=await login("ADMIN"),owner=await login("OWNER"),worker=await login("WORKER"),security=await login("SECURITY");
  const workerId=process.env.CYRENE_TEST_WORKER_ID;
  if(!workerId)throw Error("Set CYRENE_TEST_WORKER_ID to the Worker record ID from GET /services/workers");
  const units=await call(owner,"GET","/me/units");assert.ok(units.length);
  const types=await call(owner,"GET","/services/service-types");assert.ok(types.length);
  const request=await call(owner,"POST","/me/service-requests",{serviceTypeId:types[0].id,scheduledAt:new Date(Date.now()+3600000).toISOString()},undefined,{"Idempotency-Key":randomUUID()});
  await call(owner,"POST",`/services/${request.id}/assign`,{unitId:units[0].id,workerId},403);
  const task=await call(admin,"POST",`/services/${request.id}/assign`,{unitId:units[0].id,workerId});
  assert.ok((await call(worker,"GET","/me/tasks?status=all")).some(t=>t.id===task.id),"Selected worker ID does not match worker test credentials");
  await call(worker,"POST",`/me/tasks/${task.id}/start`,{});
  await call(worker,"POST",`/me/tasks/${task.id}/end`,{notes:"Integration test"});
  await call(owner,"POST",`/me/tasks/${task.id}/confirm`,{rating:5},400);
  await call(admin,"PATCH",`/workforce/tasks/${task.id}/approve`,{notes:"Integration test"});
  await call(owner,"POST",`/me/tasks/${task.id}/confirm`,{rating:5});
  const done=(await call(owner,"GET","/me/service-requests")).find(r=>r.id===request.id);
  assert.equal(done.status,"COMPLETED");assert.equal(done.task.ownerRating,5);
  console.log("PASS: owner -> admin -> worker -> admin -> owner");
  const securityMe=await call(security,"GET","/auth/me");
  const monitoring=await call(owner,"POST","/resident-live/cases",{kind:"AWAY_WATCH",unitId:units[0].id,details:"Integration test only",startsAt:new Date(Date.now()-60000).toISOString(),endsAt:new Date(Date.now()+3600000).toISOString()});
  await call(admin,"PATCH",`/resident-live/admin/cases/${monitoring.id}`,{status:"APPROVED",note:"Integration test",assignedSecurityUserId:securityMe.id});
  assert.ok((await call(security,"GET","/resident-live/security/cases")).some(c=>c.id===monitoring.id));
  await call(security,"POST",`/resident-live/security/cases/${monitoring.id}/check`,{note:"Integration check complete"});
  const entry=(await call(owner,"GET","/resident-live/cases")).find(c=>c.id===monitoring.id);
  assert.ok(entry.events.some(e=>e.action==="CHECK"));
  console.log("PASS: monitoring owner -> admin -> security -> owner");
})().catch(e=>{console.error(e.message);process.exitCode=1});
