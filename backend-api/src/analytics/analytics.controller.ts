import { Controller, Get, ServiceUnavailableException } from "@nestjs/common";
import { Role } from "@prisma/client";
import { AnalyticsService } from "./analytics.service";
import { Public } from "../auth/decorators/public.decorator";
import { Roles } from "../auth/decorators/roles.decorator";
import { PrismaService } from "../prisma/prisma.service";

@Roles(Role.ADMIN)
@Controller()
export class AnalyticsController {
  constructor(
    private readonly analyticsService: AnalyticsService,
    private readonly prisma: PrismaService
  ) {}

  @Get("dashboard/summary")
  dashboardSummary() {
    return this.analyticsService.dashboardSummary();
  }

  @Get("analytics/overview")
  overview() {
    return this.analyticsService.overview();
  }

  @Get("analytics/requests-by-month")
  requestsByMonth() {
    return this.analyticsService.requestsByMonth();
  }

  @Get("analytics/top-workers")
  topWorkers() {
    return this.analyticsService.topWorkers();
  }

  // A real check, not a hardcoded 200: pings the DB so a down database shows
  // up here instead of every endpoint failing while /health still says "ok".
  @Public()
  @Get("health")
  async health() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { status: "ok", db: "up" };
    } catch {
      throw new ServiceUnavailableException({ status: "error", db: "down" });
    }
  }
}
