import { Body, Controller, Get, Param, Patch, Post } from "@nestjs/common";
import { Role } from "@prisma/client";
import { ServicesService } from "./services.service";
import { CreateServiceRequestDto } from "./dto/create-service-request.dto";
import { UpdateStatusDto } from "./dto/update-status.dto";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { AssignServiceRequestDto } from "./dto/assign-service-request.dto";
import { Roles } from "../auth/decorators/roles.decorator";

@Controller("services")
export class ServicesController {
  constructor(private readonly servicesService: ServicesService) {}

  // Admin-only Kanban board across every owner's requests.
  @Roles(Role.ADMIN)
  @Get("board")
  board() {
    return this.servicesService.board();
  }

  // The catalog itself isn't owner-specific data — any authenticated role
  // may need it (an owner app has to show what's requestable even before
  // V3.1 adds a real owner-facing "create my request" endpoint).
  @Get("service-types")
  serviceTypes() {
    return this.servicesService.serviceTypes();
  }

  // Full worker roster is staffing data, not resident-facing.
  @Roles(Role.ADMIN)
  @Get("workers")
  workers() {
    return this.servicesService.workers();
  }

  // Still admin-only: dto.ownerId/workerId/unitId are client-supplied with no
  // ownership check, so this can't safely be opened to OWNER yet. A real
  // "owner creates their own request" endpoint (server-derives ownerId from
  // the session, never trusts it from the body) is V3.1 work, not this pass.
  @Roles(Role.ADMIN)
  @Post()
  create(@Body() dto: CreateServiceRequestDto, @CurrentUser() user: { sub: string }) {
    return this.servicesService.create(dto, user.sub);
  }

  @Roles(Role.ADMIN)
  @Post(":id/assign")
  assign(@Param("id") id: string, @Body() dto: AssignServiceRequestDto, @CurrentUser() user: { sub: string }) {
    return this.servicesService.assign(id, dto, user.sub);
  }

  @Roles(Role.ADMIN)
  @Patch(":id/status")
  updateStatus(@Param("id") id: string, @Body() dto: UpdateStatusDto, @CurrentUser() user: { sub: string }) {
    return this.servicesService.updateStatus(id, dto.status, user.sub);
  }
}
