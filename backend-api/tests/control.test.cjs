const {test}=require('node:test');
const assert=require('node:assert/strict');
const {ControlService}=require('../dist/src/control/control.service');
const {definitions}=require('../dist/src/control/control.config');
const db={
 $queryRaw:async()=>[],
 user:{findFirst:async()=>null},
 owner:{count:async()=>1},worker:{count:async()=>1},unit:{count:async()=>0,findFirst:async()=>null},
 serviceType:{count:async()=>1},resortFacility:{count:async()=>1},facilityBooking:{count:async()=>0}
};
const service=new ControlService(db);
const person={fullName:'Test Owner',email:'owner@example.test',phone:'01012345678',password:'Temporary123!',accountStatus:'ACTIVE',code:'OWN-100'};
test('preview validates real reference-code and email duplicates inside one batch',async()=>{
 const r=await service.preview('owners',[person,{...person,code:'OWN-200'}]);assert.equal(r.valid,false);assert.equal(r.errors[0].row,3);
});
test('preview refuses passwords shorter than 8 characters',async()=>{
 const r=await service.preview('workers',[{...person,specialty:'Maintenance',password:'short'}]);assert.equal(r.valid,false);
});
test('preview rejects a task for a unit not owned by the selected owner',async()=>{
 const r=await service.preview('services',[{ownerId:'owner',unitId:'wrong-unit',workerId:'worker',serviceTypeId:'type',scheduledAt:'2027-01-10T11:00:00Z'}]);assert.equal(r.valid,false);
});
test('audit, QR and completed task records cannot be directly imported',async()=>{
 for(const kind of ['audit','invitations','tasks']){assert.equal(definitions[kind].create,undefined);assert.equal((await service.preview(kind,[{}])).valid,false);}
});
test('unknown resource is rejected rather than resolving a prototype property',()=>assert.throws(()=>service.definition('constructor')));
test('valid owner preview has no write side effects',async()=>assert.equal((await service.preview('owners',[person])).valid,true));
