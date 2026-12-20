import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class AnalyticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService
  ) {}

  async dashboardSummary() {
    const [totalUnits, occupiedUnits, openServiceRequests, openComplaints, visitorsToday] = await Promise.all([
      this.prisma.unit.count(),
      this.prisma.unit.count({where:{ownerId:{not:null}}}),
      this.prisma.serviceRequest.count({
        where: { status: { in: ["PENDING", "ASSIGNED", "IN_PROGRESS"] } },
      }),
      this.prisma.complaint.count({ where: { status: { not: "RESOLVED" } } }),
      this.prisma.visitorLog.count({
        where: { enteredAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } },
      }),
    ]);

    return {
      totalUnits,
      occupiedUnits,
      openServiceRequests,
      openComplaints,
      visitorsToday,
    };
  }

  async overview() {
    const [paymentsThisMonth, totalUnits, occupiedUnits, tasks] = await Promise.all([
      this.prisma.payment.aggregate({
        where: {
          status: "PAID",
          paidAt: { gte: new Date(new Date().getFullYear(), new Date().getMonth(), 1) },
        },
        _sum: { amount: true },
      }),
      this.prisma.unit.count(),
      this.prisma.unit.count({where:{ownerId:{not:null}}}),
      this.prisma.task.findMany({
        where: { startedAt: { not: null }, endedAt: { not: null } },
        select: { startedAt: true, endedAt: true, ownerRating: true },
      }),
    ]);

    const resolutionHours = tasks
      .filter((t) => t.startedAt && t.endedAt)
      .map((t) => (t.endedAt!.getTime() - t.startedAt!.getTime()) / 36e5);

    const avgResolutionHours =
      resolutionHours.length > 0
        ? resolutionHours.reduce((a, b) => a + b, 0) / resolutionHours.length
        : 0;

    const ratings = tasks.map((t) => t.ownerRating).filter((r): r is number => r != null);
    const avgRating = ratings.length > 0 ? ratings.reduce((a, b) => a + b, 0) / ratings.length : 0;


    return {
      revenueThisMonth: paymentsThisMonth._sum.amount ?? 0,
      occupancyRate: totalUnits > 0 ? (occupiedUnits / totalUnits) * 100 : 0,
      avgResolutionHours: Number(avgResolutionHours.toFixed(1)),
      avgSatisfaction: Number(avgRating.toFixed(1)),
    };
  }

  async requestsByMonth() {
    const requests = await this.prisma.serviceRequest.findMany({
      select: { scheduledAt: true },
    });

    const counts = new Map<string, number>();
    for (const r of requests) {
      const key = `${r.scheduledAt.getFullYear()}-${String(r.scheduledAt.getMonth() + 1).padStart(2, "0")}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }

    return Array.from(counts.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, count]) => ({ month, count }));
  }

  async topWorkers() {
    const workers = await this.prisma.worker.findMany({
      include: { tasks: { where: { ownerConfirmed: true } } },
    });

    return workers
      .map((w) => ({ id: w.id, fullName: w.fullName, completedTasks: w.tasks.length }))
      .sort((a, b) => b.completedTasks - a.completedTasks)
      .slice(0, 5);
  }
}
