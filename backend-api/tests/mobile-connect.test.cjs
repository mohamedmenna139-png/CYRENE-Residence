const test = require('node:test');
const assert = require('node:assert/strict');
const { MobileConnectService, requestStage, buildTimeline, maskIdentity } = require('../dist/src/mobile-connect/mobile-connect.service.js');

const task = (over = {}) => ({ id: 't1', startedAt: null, endedAt: null, approvalStatus: 'NOT_SUBMITTED', supervisorApprovedAt: null, supervisorNotes: null, ...over });

test('stage follows the evidence: pending → assigned → accepted → in progress → awaiting review → completed', () => {
  assert.equal(requestStage('PENDING', null, undefined), 'PENDING');
  assert.equal(requestStage('ASSIGNED', task(), undefined), 'ASSIGNED');
  assert.equal(requestStage('ASSIGNED', task(), { acceptedAt: new Date().toISOString() }), 'ACCEPTED');
  assert.equal(requestStage('IN_PROGRESS', task({ startedAt: new Date() }), undefined), 'IN_PROGRESS');
  assert.equal(requestStage('IN_PROGRESS', task({ startedAt: new Date(), endedAt: new Date(), approvalStatus: 'PENDING' }), undefined), 'AWAITING_REVIEW');
  assert.equal(requestStage('COMPLETED', task({ approvalStatus: 'APPROVED' }), undefined), 'COMPLETED');
  assert.equal(requestStage('CANCELLED', task(), undefined), 'CANCELLED');
});

test('stage never falls behind the stored administrative status', () => {
  assert.equal(requestStage('IN_PROGRESS', task(), undefined), 'IN_PROGRESS');
});

test('a rejected submission returns the task to in-progress, not awaiting review', () => {
  const t = task({ startedAt: new Date(), endedAt: null, approvalStatus: 'REJECTED', supervisorApprovedAt: new Date(), supervisorNotes: 'redo' });
  assert.equal(requestStage('IN_PROGRESS', t, undefined), 'IN_PROGRESS');
  const tl = buildTimeline({ createdAt: new Date(1000), assignedAt: new Date(2000), cancelledAt: null, task: t, events: undefined, status: 'IN_PROGRESS' });
  assert.ok(tl.some(e => e.key === 'RETURNED' && e.note === 'redo'));
  assert.ok(!tl.some(e => e.key === 'COMPLETED'));
});

test('timeline keeps unknown timestamps as null instead of inventing them', () => {
  const tl = buildTimeline({ createdAt: null, assignedAt: null, cancelledAt: null, task: task(), events: undefined, status: 'ASSIGNED' });
  assert.deepEqual(tl.map(e => [e.key, e.at]), [['PENDING', null], ['ASSIGNED', null]]);
});

test('timeline orders accepted, issues and execution chronologically', () => {
  const t = task({ startedAt: new Date(5000), endedAt: new Date(7000), approvalStatus: 'APPROVED', supervisorApprovedAt: new Date(8000) });
  const ev = { acceptedAt: new Date(3000).toISOString(), issues: [{ id: 'i', type: 'DELAY', note: 'part', at: new Date(4000).toISOString() }] };
  const tl = buildTimeline({ createdAt: new Date(1000), assignedAt: new Date(2000), cancelledAt: null, task: t, events: ev, status: 'COMPLETED' });
  assert.deepEqual(tl.map(e => e.key), ['PENDING', 'ASSIGNED', 'ACCEPTED', 'DELAY', 'IN_PROGRESS', 'AWAITING_REVIEW', 'COMPLETED']);
});

test('identity numbers are masked to the last four characters', () => {
  assert.equal(maskIdentity('29801011234567'), '••••••••••4567');
  assert.equal(maskIdentity('A12'), '•••');
  assert.equal(maskIdentity(''), null);
  assert.equal(maskIdentity(undefined), null);
});

function fixture({ taskRow } = {}) {
  const calls = [];
  const db = {
    worker: { findUnique: async () => ({ id: 'w1', fullName: 'Worker One', status: 'ACTIVE' }) },
    task: { findUnique: async () => taskRow },
    adminRecord: { findUnique: async () => null },
    user: { findMany: async () => [{ id: 'admin-1' }] },
    managementNotice: { create: async () => calls.push('notice'), createMany: async () => calls.push('notices') },
    serviceRequest: { update: async () => calls.push('status') },
    mediaAsset: { findFirst: async () => null },
    $executeRaw: async () => calls.push('events'),
  };
  db.$transaction = async fn => fn(db);
  const audit = { log: async () => calls.push('audit') };
  const push = { sendToUser: async () => calls.push('push') };
  return { calls, service: new MobileConnectService(db, audit, push) };
}
const ownTask = (over = {}) => ({ id: 't1', workerId: 'w1', serviceRequestId: 'r1', endedAt: null, serviceRequest: { status: 'ASSIGNED', serviceType: { name: 'AC' }, owner: { userId: 'owner-user' } }, ...over });

test('a worker cannot accept another worker\'s task, and nothing is written', async () => {
  const { service, calls } = fixture({ taskRow: ownTask({ workerId: 'someone-else' }) });
  await assert.rejects(service.acceptTask('u1', 't1'), e => e.getStatus() === 404);
  assert.deepEqual(calls, []);
});

test('accepting an own task records the event, notifies owner and audits', async () => {
  const { service, calls } = fixture({ taskRow: ownTask() });
  const r = await service.acceptTask('u1', 't1', 'on my way');
  assert.equal(r.alreadyAccepted, false);
  assert.deepEqual(calls, ['events', 'notices', 'notice', 'audit', 'push']);
});

test('closed tasks reject new issue reports', async () => {
  const { service, calls } = fixture({ taskRow: ownTask({ serviceRequest: { status: 'COMPLETED', serviceType: { name: 'AC' }, owner: { userId: 'o' } } }) });
  await assert.rejects(service.reportIssue('u1', 't1', { type: 'DELAY', note: 'late part' }), e => e.getStatus() === 409);
  assert.deepEqual(calls, []);
});

test('issue evidence must be an image uploaded by the same worker', async () => {
  const { service, calls } = fixture({ taskRow: ownTask() });
  await assert.rejects(service.reportIssue('u1', 't1', { type: 'PROBLEM', note: 'leak found', photoUrl: '/media/not-mine' }), e => e.getStatus() === 400);
  assert.deepEqual(calls, []);
});

test('a technical problem is reported to administration only; delays also reach the resident', async () => {
  const a = fixture({ taskRow: ownTask() });
  await a.service.reportIssue('u1', 't1', { type: 'PROBLEM', note: 'hidden leak' });
  assert.deepEqual(a.calls, ['events', 'notices', 'audit']);
  const b = fixture({ taskRow: ownTask() });
  await b.service.reportIssue('u1', 't1', { type: 'DELAY', note: 'waiting for part' });
  assert.deepEqual(b.calls, ['events', 'notices', 'notice', 'audit', 'push']);
});
