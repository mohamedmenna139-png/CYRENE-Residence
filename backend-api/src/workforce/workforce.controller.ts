import { Body, Controller, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { Role } from "@prisma/client";
import { Roles } from "../auth/decorators/roles.decorator";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { WorkforceService } from "./workforce.service";
import { CreateWorkerDto } from "./dto/create-worker.dto";
import { IsISO8601, IsOptional, IsString, MaxLength } from "class-validator";
import { UpdateWorkerDto } from "./dto/update-worker.dto";

class TaskReviewDto { @IsOptional() @IsString() @MaxLength(1000) notes?: string; }
class CreateWorkerShiftDto { @IsString() workerId!: string; @IsISO8601() startsAt!: string; @IsISO8601() endsAt!: string; @IsOptional() @IsString() @MaxLength(1000) notes?: string; }

// Staffing data (who works here, contact info, employment status) is
// management data, same reasoning as owners.controller.ts — never resident
// or worker-peer facing. A worker's OWN profile/attendance lives under
// /me/*, not here.
@Roles(Role.ADMIN)
@Controller("workforce")
export class WorkforceController {
  constructor(private readonly workforceService: WorkforceService) {}

  @Get("workers")
  list() {
    return this.workforceService.list();
  }

  @Post("workers")
  create(@Body() dto: CreateWorkerDto) {
    return this.workforceService.create(dto);
  }

  @Patch("workers/:id")
  update(@Param("id") id: string, @Body() dto: UpdateWorkerDto, @CurrentUser() user: { sub: string }) {
    return this.workforceService.update(id, dto, user.sub);
  }

  @Get("tasks/pending-approval")
  pendingApproval() {
    return this.workforceService.pendingApproval();
  }

  @Patch("tasks/:id/approve")
  approveTask(@Param("id") id: string, @Body() dto: TaskReviewDto, @CurrentUser() user: { sub: string }) {
    return this.workforceService.reviewTask(id, user.sub, "APPROVED", dto.notes);
  }

  @Patch("tasks/:id/reject")
  rejectTask(@Param("id") id: string, @Body() dto: TaskReviewDto, @CurrentUser() user: { sub: string }) {
    return this.workforceService.reviewTask(id, user.sub, "REJECTED", dto.notes);
  }

  @Get("shifts")
  shifts() { return this.workforceService.listShifts(); }

  @Post("shifts")
  createShift(@Body() dto: CreateWorkerShiftDto, @CurrentUser() user: { sub: string }) {
    return this.workforceService.createShift(dto, user.sub);
  }

  @Get("attendance")
  getAttendance(@Query("workerId") workerId?: string) {
    return this.workforceService.getAttendance(workerId);
  }
}
