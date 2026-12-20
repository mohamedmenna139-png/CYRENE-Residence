// Business rules added for the admin redesign. Runs against compiled output:
//   npm run build && node --test tests/admin-rules.test.cjs
// CYRENE_DIST may point at another compiled copy (the folder that contains src/).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const dist = process.env.CYRENE_DIST || path.join(__dirname, '../dist');
const { ControlService } = require(path.join(dist, 'src/control/control.service'));
const { AdminService } = require(path.join(dist, 'src/control/admin.service'));
const { OwnersService } = require(path.join(dist, 'src/owners/owners.service'));

const status = async (fn) => { try { await fn(); return 'ok'; } catch (e) { return e.getStatus ? e.getStatus() : String(e); } };
const future = (h) => new Date(Date.now() + h * 3600000).toISOString();

// Minimal Prisma double for ControlService.preview: every referenced record exists, nothing overlaps.
const controlDb = (over = {}) => ({
  $queryRaw: async () => [],
  user: { findFirst: async () => null },
  owner: { count: async () => 1 }, worker: { count: async () => 1 }, unit: { count: async () => 1, findFirst: async () => null },
  serviceType: { count: async () => 1, findFirst: async () => null }, resortFacility: { count: async () => 1, findFirst: async () => null },
  facilityBooking: { count: async () => 0 }, payment: { count: async () => 1 },
  ...over,
});
const firstError = async (db, kind, row) => (await new ControlService(db).preview(kind, [row])).errors[0]?.message ?? null;
const booking = { facilityId: 'fac', ownerId: 'own', startsAt: future(24), endsAt: future(26), status: 'PENDING' };

test('reservations must start in the future', async () => {
  assert.match(await firstError(controlDb(), 'bookings', { ...booking, startsAt: future(-3), endsAt: future(-1) }), /future/);
});
test('reservations must end after they start', async () => {
  assert.match(await firstError(controlDb(), 'bookings', { ...booking, endsAt: future(23) }), /End must be after start/);
});
test('overlapping reservation of the same facility is refused', async () => {
  assert.match(await firstError(controlDb({ facilityBooking: { count: async () => 1 } }), 'bookings', booking), /overlaps/);
});
test('a valid future reservation passes', async () => {
  assert.equal(await firstError(controlDb(), 'bookings', booking), null);
});
test('a PAID payment needs a payment date, and only PAID records may carry one', async () => {
  const pay = { ownerId: 'own', amount: 100, dueDate: '2027-01-01' };
  assert.match(await firstError(controlDb(), 'payments', { ...pay, status: 'PAID' }), /payment date/);
  assert.match(await firstError(controlDb(), 'payments', { ...pay, status: 'PENDING', paidAt: '2027-01-02' }), /Only paid/);
  assert.equal(await firstError(controlDb(), 'payments', { ...pay, status: 'PAID', paidAt: '2027-01-02' }), null);
});
test('duplicate facility and catalog names are refused case-insensitively', async () => {
  const dupe = { findFirst: async () => ({ id: 'existing' }), count: async () => 1 };
  assert.match(await firstError(controlDb({ resortFacility: dupe }), 'facilities', { name: 'Main Pool', description: 'x', availability: 'ACTIVE' }), /already exists/);
});

// --- Ownership transfer
const transferDb = (activeTasks) => {
  const calls = { transaction: 0 };
  return { calls, db: {
    unit: { findUnique: async () => ({ id: 'u1', ownerId: 'oldOwner' }) },
    owner: { findUnique: async ({ where }) => ({ id: where.id }) },
    task: { count: async () => activeTasks },
    $transaction: async () => { calls.transaction++; },
  } };
};
test('ownership transfer is refused while the unit has active tasks, before any write', async () => {
  const { db, calls } = transferDb(2);
  assert.equal(await status(() => new OwnersService(db, { log: async () => {} }).transferUnit('u1', { newOwnerId: 'newOwner' }, 'admin')), 409);
  assert.equal(calls.transaction, 0);
});
test('ownership transfer to the current owner is refused', async () => {
  const { db } = transferDb(0);
  assert.equal(await status(() => new OwnersService(db, { log: async () => {} }).transferUnit('u1', { newOwnerId: 'oldOwner' }, 'admin')), 400);
});

// --- Account status and profile photos
const adminWith = (userStatus, extra = {}) => {
  const seen = { userUpdate: 0, revoked: 0, audit: [] };
  const tx = {
    owner: { findUnique: async () => ({ id: 'o1', userId: 'u1' }) },
    user: { findUniqueOrThrow: async () => ({ id: 'u1', status: userStatus }), update: async () => { seen.userUpdate++; } },
    session: { updateMany: async () => { seen.revoked++; } },
    worker: { update: async () => {} },
  };
  const db = { $transaction: async (fn) => fn(tx), owner: { count: async () => 1 }, mediaAsset: { findFirst: async () => null }, $executeRaw: async () => 1, ...extra };
  return { seen, svc: new AdminService(db, {}, { log: async (e) => { seen.audit.push(e.action); } }) };
};
test('suspending an account revokes its sessions and is audited', async () => {
  const { svc, seen } = adminWith('ACTIVE');
  assert.deepEqual(await svc.setAccountStatus('owners', 'o1', 'SUSPENDED', 'admin'), { success: true, status: 'SUSPENDED' });
  assert.equal(seen.userUpdate, 1); assert.equal(seen.revoked, 1); assert.deepEqual(seen.audit, ['accounts.suspend']);
});
test('suspending an already suspended account is a conflict and writes nothing', async () => {
  const { svc, seen } = adminWith('SUSPENDED');
  assert.equal(await status(() => svc.setAccountStatus('owners', 'o1', 'SUSPENDED', 'admin')), 409);
  assert.equal(seen.userUpdate, 0); assert.deepEqual(seen.audit, []);
});
test('only ACTIVE and SUSPENDED are accepted, and only for people profiles', async () => {
  const { svc } = adminWith('ACTIVE');
  assert.equal(await status(() => svc.setAccountStatus('owners', 'o1', 'DELETED', 'admin')), 400);
  assert.equal(await status(() => svc.setAccountStatus('units', 'o1', 'SUSPENDED', 'admin')), 400);
});
test('profile photo must be an image uploaded by administration', async () => {
  assert.equal(await status(() => adminWith('ACTIVE').svc.setPhoto('owners', 'o1', 'https://example.com/a.png', 'admin')), 400);
  assert.equal(await status(() => adminWith('ACTIVE').svc.setPhoto('owners', 'o1', '/media/abc', 'admin')), 400);
  const pdf = adminWith('ACTIVE', { mediaAsset: { findFirst: async () => ({ mimeType: 'application/pdf' }) } });
  assert.equal(await status(() => pdf.svc.setPhoto('owners', 'o1', '/media/abc', 'admin')), 400);
  const img = adminWith('ACTIVE', { mediaAsset: { findFirst: async () => ({ mimeType: 'image/png' }) } });
  assert.deepEqual(await img.svc.setPhoto('owners', 'o1', '/media/abc', 'admin'), { success: true, profilePhotoUrl: '/media/abc' });
  assert.deepEqual(img.seen.audit, ['control.update']);
});
test('reports refuse a reversed date range', async () => {
  assert.equal(await status(() => adminWith('ACTIVE').svc.reports('2026-12-10', '2026-01-01')), 400);
});
