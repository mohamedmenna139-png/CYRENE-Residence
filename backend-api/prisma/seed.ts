import { PrismaClient, Owner, Unit, Worker } from "@prisma/client";
import * as bcrypt from "bcryptjs";

type OwnerWithUnits = Owner & { units: Unit[] };

const prisma = new PrismaClient();

async function main() {
  const adminPassword = await bcrypt.hash("Cyrene@2026", 10);
  await prisma.user.upsert({
    where: { email: "admin@cyreneresidence.com" },
    update: {},
    create: {
      email: "admin@cyreneresidence.com",
      password: adminPassword,
      role: "ADMIN",
    },
  });

  const existingServiceTypeCount = await prisma.serviceType.count();
  if (existingServiceTypeCount === 0) {
    await prisma.serviceType.createMany({
      data: [
        { name: "Standard Cleaning", category: "CLEANING" },
        { name: "Deep Cleaning", category: "CLEANING" },
        { name: "AC Maintenance", category: "MAINTENANCE" },
        { name: "Pool Area Upkeep", category: "MAINTENANCE" },
      ],
    });
  }

  const ownerSeeds = [
    { fullName: "Nadia Farouk", email: "nadia.farouk@example.com", unitType: "VILLA" as const, unitNumber: "7", block: "Zone A" },
    { fullName: "Hassan Ali", email: "hassan.ali@example.com", unitType: "APARTMENT" as const, unitNumber: "11", building: "Block 2" },
    { fullName: "Mona Said", email: "mona.said@example.com", unitType: "STUDIO" as const, unitNumber: "4", building: "Building 3" },
    { fullName: "Youssef Adel", email: "youssef.adel@example.com", unitType: "UNIT" as const, unitNumber: "18", building: "Block 1" },
    { fullName: "Rania Kamel", email: "rania.kamel@example.com", unitType: "VILLA" as const, unitNumber: "3", block: "Zone B" },
  ];

  const ownerPassword = await bcrypt.hash("Owner@2026", 10);
  const owners: OwnerWithUnits[] = [];
  for (const seed of ownerSeeds) {
    const existingUser = await prisma.user.findUnique({ where: { email: seed.email } });
    if (existingUser) {
      const owner = await prisma.owner.findUnique({ where: { userId: existingUser.id }, include: { units: true } });
      if (owner) {
        owners.push(owner);
        continue;
      }
    }

    const user = await prisma.user.create({
      data: { email: seed.email, password: ownerPassword, role: "OWNER" },
    });

    const owner = await prisma.owner.create({
      data: {
        userId: user.id,
        fullName: seed.fullName,
        units: {
          create: { type: seed.unitType, number: seed.unitNumber, block: seed.block, building: seed.building },
        },
      },
      include: { units: true },
    });
    await prisma.ownership.create({
      data: { unitId: owner.units[0].id, ownerId: owner.id, validFrom: new Date() },
    });
    owners.push(owner);
  }

  for (const [i, owner] of owners.entries()) {
    await prisma.payment.create({
      data: {
        ownerId: owner.id,
        amount: 15000 + i * 2500,
        dueDate: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
        paidAt: i === 2 ? null : new Date(),
        status: i === 2 ? "OVERDUE" : i === 4 ? "PENDING" : "PAID",
      },
    });
  }

  const workerSeeds = [
    { fullName: "Mahmoud Yousef", specialty: "Cleaning", email: "mahmoud.yousef@cyreneresidence.com", phone: "+201001112222", skills: ["cleaning", "deep-cleaning"] },
    { fullName: "Karim Reda", specialty: "AC & Electrical", email: "karim.reda@cyreneresidence.com", phone: "+201001112223", skills: ["ac", "electrical"] },
    { fullName: "Sara Hany", specialty: "Cleaning", email: "sara.hany@cyreneresidence.com", phone: "+201001112224", skills: ["cleaning"] },
    { fullName: "Omar Tarek", specialty: "Facilities", email: "omar.tarek@cyreneresidence.com", phone: "+201001112225", skills: ["facilities", "pool"] },
  ];
  const workerPassword = await bcrypt.hash("Worker@2026", 10);
  const workers: Worker[] = [];
  for (const seed of workerSeeds) {
    let user = await prisma.user.findUnique({ where: { email: seed.email } });
    if (!user) {
      user = await prisma.user.create({ data: { email: seed.email, password: workerPassword, role: "WORKER" } });
    }
    const existing = await prisma.worker.findUnique({ where: { userId: user.id } });
    const worker =
      existing ??
      (await prisma.worker.create({
        data: {
          userId: user.id,
          fullName: seed.fullName,
          specialty: seed.specialty,
          phone: seed.phone,
          skills: seed.skills,
        },
      }));
    workers.push(worker);
  }

  // One worker currently clocked in, so /workforce/workers and /me/attendance
  // have something real to show without extra manual steps.
  const openAttendance = await prisma.attendance.findFirst({ where: { workerId: workers[0].id, checkOutAt: null } });
  if (!openAttendance) {
    await prisma.attendance.create({ data: { workerId: workers[0].id } });
  }

  const types = await prisma.serviceType.findMany();
  const unit = (owner: (typeof owners)[number]) => owner.units[0];

  const requestSeeds = [
    { owner: owners[0], type: types[2], worker: workers[1], status: "ASSIGNED" as const },
    { owner: owners[1], type: types[1], worker: workers[0], status: "IN_PROGRESS" as const },
    { owner: owners[2], type: types[0], worker: workers[2], status: "COMPLETED" as const },
    { owner: owners[4], type: types[3], worker: null, status: "PENDING" as const },
    { owner: owners[4], type: types[0], worker: null, status: "PENDING" as const },
  ];

  for (const seed of requestSeeds) {
    const request = await prisma.serviceRequest.create({
      data: {
        ownerId: seed.owner.id,
        serviceTypeId: seed.type.id,
        scheduledAt: new Date(),
        status: seed.status,
      },
    });

    if (seed.worker) {
      await prisma.task.create({
        data: {
          serviceRequestId: request.id,
          unitId: unit(seed.owner).id,
          workerId: seed.worker.id,
          startedAt: seed.status === "COMPLETED" || seed.status === "IN_PROGRESS" ? new Date(Date.now() - 2 * 36e5) : null,
          endedAt: seed.status === "COMPLETED" ? new Date() : null,
          ownerConfirmed: seed.status === "COMPLETED",
          ownerRating: seed.status === "COMPLETED" ? 5 : null,
        },
      });
    }
  }

  await prisma.announcement.createMany({
    data: [
      { title: "Christmas Eve Gathering", body: "Join us at the Clubhouse for a seaside evening with music and dinner.", type: "EVENT" },
      { title: "Water Supply Maintenance", body: "Water will be shut off in Block 4 from 10 AM to 2 PM for scheduled works.", type: "MAINTENANCE" },
      { title: "New Gym Equipment", body: "The fitness center now has two new treadmills and a full rack of free weights.", type: "NEWS" },
    ],
  });

  await prisma.complaint.createMany({
    data: [
      { ownerId: owners[0].id, subject: "Noise", description: "Noise from Villa 9 construction", status: "OPEN" },
      { ownerId: owners[1].id, subject: "Elevator", description: "Elevator out of service, Block 2", status: "IN_PROGRESS" },
      { ownerId: owners[2].id, subject: "AC repair", description: "Slow response on AC repair", status: "RESOLVED", response: "Technician dispatched and issue fixed." },
    ],
  });

  await prisma.appointment.createMany({
    data: [
      { ownerId: owners[0].id, requestedAt: new Date(Date.now() + 3 * 36e5), status: "PENDING", notes: "Lease renewal" },
      { ownerId: owners[1].id, requestedAt: new Date(Date.now() + 24 * 36e5), status: "CONFIRMED", notes: "Unit inspection" },
    ],
  });

  const qrInvite = await prisma.qrInvite.create({
    data: {
      ownerId: owners[0].id,
      guestName: "Ahmed Fathy",
      maxGuests: 2,
      validFrom: new Date(),
      validTo: new Date(Date.now() + 24 * 36e5),
      status: "USED",
      usedAt: new Date(),
    },
  });

  await prisma.visitorLog.createMany({
    data: [
      { name: "Ahmed Fathy", reason: "Guest", qrInviteId: qrInvite.id },
      { name: "Delivery — Talabat", reason: "Delivery" },
      { name: "Laila Hossam", reason: "Guest" },
    ],
  });

  const existingVehicle = await prisma.vehicle.findFirst({ where: { ownerId: owners[0].id } });
  if (!existingVehicle) {
    await prisma.vehicle.create({
      data: { ownerId: owners[0].id, plateNumber: "ش ع د 1234", color: "White", model: "Toyota Fortuner" },
    });
  }

  // A FAMILY-role account for one owner's household, with a couple of
  // permissions granted, so /me/household has a real example to show.
  const familyEmail = "mariam.farouk@example.com";
  let familyUser = await prisma.user.findUnique({ where: { email: familyEmail } });
  if (!familyUser) {
    familyUser = await prisma.user.create({
      data: { email: familyEmail, password: ownerPassword, role: "FAMILY" },
    });
    await prisma.householdMember.create({
      data: {
        ownerId: owners[0].id,
        userId: familyUser.id,
        fullName: "Mariam Farouk",
        relationship: "Daughter",
        permissions: {
          create: [{ permission: "service_requests.create" }, { permission: "complaints.create" }],
        },
      },
    });
  }

  // Fine-grained permission catalog, layered on top of the coarse Role enum.
  // Today there's only one real "staff" role (ADMIN), so everything is
  // granted to ADMIN — splitting ADMIN into sub-roles (e.g. a
  // finance-only or front-desk-only staff account) is an explicit pending
  // decision the implementation guide reserves for later, not something to
  // invent here. The catalog exists now so that split is a RolePermission
  // change later, not a schema migration.
  const permissionSeeds = [
    { key: "owners.read", description: "View the owner and unit roster" },
    { key: "owners.manage", description: "Create and edit owners and units" },
    { key: "services.read", description: "View service requests and the dispatch board" },
    { key: "services.manage", description: "Create, assign, and update service requests" },
    { key: "security.read", description: "View visitor logs, QR invites, and gate staff" },
    { key: "security.verify", description: "Issue QR invites and log visitor entries" },
    { key: "complaints.read", description: "View owner complaints" },
    { key: "complaints.manage", description: "Respond to and resolve complaints" },
    { key: "appointments.read", description: "View the appointments calendar" },
    { key: "appointments.manage", description: "Confirm or reject appointment requests" },
    { key: "announcements.manage", description: "Publish community announcements" },
    { key: "analytics.read", description: "View dashboard and analytics data" },
    { key: "audit.read", description: "View the audit log" },
    { key: "users.manage", description: "Suspend or reactivate user accounts" },
    { key: "workforce.manage", description: "Create and update worker profiles and status" },
    { key: "attendance.read", description: "View worker attendance records" },
    { key: "ownership.transfer", description: "Move a unit to a different owner" },
  ];

  for (const seed of permissionSeeds) {
    const permission = await prisma.permission.upsert({
      where: { key: seed.key },
      update: { description: seed.description },
      create: seed,
    });

    await prisma.rolePermission.upsert({
      where: { role_permissionId: { role: "ADMIN", permissionId: permission.id } },
      update: {},
      create: { role: "ADMIN", permissionId: permission.id },
    });
  }

  const securityUser = await prisma.user.upsert({
    where: { email: "guard1@cyreneresidence.com" },
    update: {},
    create: { email: "guard1@cyreneresidence.com", password: workerPassword, role: "SECURITY" },
  });
  const securityStaff = await prisma.securityStaff.upsert({
    where: { userId: securityUser.id },
    update: {},
    create: { userId: securityUser.id, fullName: "Tarek Mostafa" },
  });
  await prisma.securityShift.create({
    data: { securityId: securityStaff.id, startedAt: new Date(Date.now() - 4 * 36e5) },
  });

  const existingIncident = await prisma.incident.findFirst({ where: { reportedByUserId: securityUser.id } });
  if (!existingIncident) {
    await prisma.incident.create({
      data: {
        reportedByUserId: securityUser.id,
        description: "Unattended car blocking the service gate for ~20 minutes",
        severity: "LOW",
      },
    });
  }

  const existingParcel = await prisma.parcel.findFirst({ where: { ownerId: owners[0].id, status: "PENDING" } });
  if (!existingParcel) {
    await prisma.parcel.create({
      data: {
        ownerId: owners[0].id,
        description: "Amazon box, medium size",
        receivedById: securityUser.id,
      },
    });
  }

  // eslint-disable-next-line no-console
  console.log("Seed complete. Admin login: admin@cyreneresidence.com / Cyrene@2026");
}

main()
  .catch((e) => {
    // eslint-disable-next-line no-console
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
