/**
 * One-time backfill for the Ownership model introduced alongside this
 * change. Every Unit already has a current owner (Unit.ownerId), but that
 * predates Ownership existing at all, so there's no history row for it yet.
 *
 * This does NOT try to reconstruct when each unit was actually acquired —
 * that information was never captured, and guessing it (e.g. borrowing the
 * owner's account-creation date) would be presenting a fabricated date as
 * real history. Instead it opens an Ownership stint starting now, which
 * means: "ownership tracking begins here" — accurate going forward, honest
 * about the past.
 *
 * Idempotent: safe to run more than once. A unit that already has an open
 * (validTo = null) Ownership row is skipped.
 *
 * Run once, after migrating, before relying on Ownership data:
 *   npx ts-node prisma/backfill-ownership.ts
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const units = await prisma.unit.findMany({ select: { id: true, ownerId: true, number: true } });

  let created = 0;
  let skipped = 0;

  for (const unit of units) {
    if (!unit.ownerId) { skipped++; continue; }
    const openStint = await prisma.ownership.findFirst({
      where: { unitId: unit.id, validTo: null },
    });

    if (openStint) {
      skipped++;
      continue;
    }

    await prisma.ownership.create({
      data: { unitId: unit.id, ownerId: unit.ownerId, validFrom: new Date() },
    });
    created++;
  }

  // eslint-disable-next-line no-console
  console.log(`Ownership backfill complete: ${created} stint(s) created, ${skipped} unit(s) already had one.`);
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
