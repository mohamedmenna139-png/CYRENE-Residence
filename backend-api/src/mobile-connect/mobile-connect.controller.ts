import { BadRequestException, Body, Controller, Get, Param, Post, Query } from "@nestjs/common";
import { Role } from "@prisma/client";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { Roles } from "../auth/decorators/roles.decorator";
import { MobileConnectService } from "./mobile-connect.service";
import { TaskAcceptDto, TaskIssueDto } from "./mobile-connect.dto";

type Actor = { sub: string; role: Role };

/**
 * Read models and task actions used by the Flutter Owner, Worker and Security apps.
 * Every route is role-gated here and ownership-scoped inside the service.
 */
@Controller("mobile-connect")
export class MobileConnectController {
  constructor(private readonly service: MobileConnectService) {}

  // Shared
  @Roles(Role.ADMIN, Role.OWNER, Role.WORKER, Role.SECURITY, Role.FAMILY)
  @Get("announcements") announcements() { return this.service.announcements(); }

  @Roles(Role.ADMIN, Role.OWNER, Role.WORKER, Role.SECURITY, Role.FAMILY)
  @Get("transport") transport() { return this.service.transport(); }

  // Owner
  @Roles(Role.OWNER) @Get("owner/profile") ownerProfile(@CurrentUser() a: Actor) { return this.service.ownerProfile(a.sub); }
  @Roles(Role.OWNER) @Get("owner/properties") ownerProperties(@CurrentUser() a: Actor) { return this.service.ownerProperties(a.sub); }
  @Roles(Role.OWNER) @Get("owner/payments") ownerPayments(@CurrentUser() a: Actor) { return this.service.ownerPayments(a.sub); }
  @Roles(Role.OWNER) @Get("owner/finance") ownerFinance(@CurrentUser() a: Actor) { return this.service.ownerFinance(a.sub); }
  @Roles(Role.OWNER) @Get("owner/dashboard") ownerDashboard(@CurrentUser() a: Actor) { return this.service.ownerDashboard(a.sub); }
  @Roles(Role.OWNER) @Get("owner/maintenance") ownerMaintenance(@CurrentUser() a: Actor) { return this.service.ownerRequests(a.sub); }
  @Roles(Role.OWNER) @Get("owner/requests") ownerRequests(@CurrentUser() a: Actor) { return this.service.ownerRequests(a.sub); }
  @Roles(Role.OWNER) @Get("owner/requests/:id") async ownerRequest(@CurrentUser() a: Actor, @Param("id") id: string) { return (await this.service.ownerRequests(a.sub, id))[0]; }

  // Worker & security staff profile
  @Roles(Role.WORKER, Role.SECURITY) @Get("staff/profile") staffProfile(@CurrentUser() a: Actor) { return this.service.staffProfile(a.sub, a.role); }

  // Security
  @Roles(Role.ADMIN, Role.SECURITY) @Get("security/unit-lookup")
  unitLookup(@Query("number") number?: string) {
    if (!number || number.trim().length > 40) throw new BadRequestException("Enter a unit number");
    return this.service.unitLookup(number);
  }
  @Roles(Role.ADMIN, Role.SECURITY) @Get("security/invites/:code") inspectInvite(@Param("code") code: string) { return this.service.inspectInvite(code); }

  // Worker
  @Roles(Role.WORKER) @Get("worker/tasks")
  workerTasks(@CurrentUser() a: Actor, @Query("status") status?: string) { return this.service.workerTasks(a.sub, status === "all" ? "all" : "active"); }
  @Roles(Role.WORKER) @Post("worker/tasks/:id/accept")
  acceptTask(@CurrentUser() a: Actor, @Param("id") id: string, @Body() dto: TaskAcceptDto) { return this.service.acceptTask(a.sub, id, dto.note); }
  @Roles(Role.WORKER) @Post("worker/tasks/:id/issues")
  reportIssue(@CurrentUser() a: Actor, @Param("id") id: string, @Body() dto: TaskIssueDto) { return this.service.reportIssue(a.sub, id, dto); }
}
