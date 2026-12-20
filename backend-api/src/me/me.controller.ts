import { Body, Controller, Delete, Get, Headers, Param, Patch, Post, Query } from "@nestjs/common";
import { Role } from "@prisma/client";
import { Roles } from "../auth/decorators/roles.decorator";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { MeOwnerService } from "./me-owner.service";
import { MeWorkerService } from "./me-worker.service";
import { CreateMyServiceRequestDto } from "./dto/create-my-service-request.dto";
import { CreateMyComplaintDto } from "./dto/create-my-complaint.dto";
import { CreateMyAppointmentDto } from "./dto/create-my-appointment.dto";
import { CreateMyQrInviteDto } from "./dto/create-my-qr-invite.dto";
import { CreateMyVehicleDto } from "./dto/create-my-vehicle.dto";
import { InviteHouseholdMemberDto, UpdateHouseholdPermissionsDto } from "./dto/household.dto";
import { ConfirmTaskDto, EndTaskDto, StartTaskDto } from "./dto/task-lifecycle.dto";
import { GeoPointDto } from "./dto/geo-point.dto";
import { TaskLocationDto, TaskNoteDto, OfflineSyncDto } from "./dto/task-operations.dto";

type AuthUser = { sub: string };

@Controller("me")
export class MeController {
  constructor(
    private readonly ownerService: MeOwnerService,
    private readonly workerService: MeWorkerService
  ) {}

  // ---- Owner: profile ----

  @Roles(Role.OWNER)
  @Get("profile")
  getProfile(@CurrentUser() user: AuthUser) {
    return this.ownerService.getProfile(user.sub);
  }

  // ---- Owner: units ----

  @Roles(Role.OWNER)
  @Get("units")
  getUnits(@CurrentUser() user: AuthUser) {
    return this.ownerService.getUnits(user.sub);
  }

  // ---- Owner: service requests ----

  @Roles(Role.OWNER)
  @Get("service-requests")
  getServiceRequests(@CurrentUser() user: AuthUser) {
    return this.ownerService.getServiceRequests(user.sub);
  }

  @Roles(Role.OWNER)
  @Post("service-requests")
  createServiceRequest(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateMyServiceRequestDto,
    @Headers("idempotency-key") idempotencyKey?: string
  ) {
    return this.ownerService.createServiceRequest(user.sub, dto, idempotencyKey);
  }

  // ---- Owner: complaints ----

  @Roles(Role.OWNER)
  @Get("complaints")
  getComplaints(@CurrentUser() user: AuthUser) {
    return this.ownerService.getComplaints(user.sub);
  }

  @Roles(Role.OWNER)
  @Post("complaints")
  createComplaint(@CurrentUser() user: AuthUser, @Body() dto: CreateMyComplaintDto) {
    return this.ownerService.createComplaint(user.sub, dto);
  }

  // ---- Owner: appointments ----

  @Roles(Role.OWNER)
  @Get("appointments")
  getAppointments(@CurrentUser() user: AuthUser) {
    return this.ownerService.getAppointments(user.sub);
  }

  @Roles(Role.OWNER)
  @Post("appointments")
  createAppointment(@CurrentUser() user: AuthUser, @Body() dto: CreateMyAppointmentDto) {
    return this.ownerService.createAppointment(user.sub, dto);
  }

  // ---- Owner: QR invites ----

  @Roles(Role.OWNER)
  @Get("qr-invites")
  getQrInvites(@CurrentUser() user: AuthUser) {
    return this.ownerService.getQrInvites(user.sub);
  }

  @Roles(Role.OWNER)
  @Post("qr-invites")
  createQrInvite(@CurrentUser() user: AuthUser, @Body() dto: CreateMyQrInviteDto) {
    return this.ownerService.createQrInvite(user.sub, dto);
  }

  // ---- Owner: vehicles ----

  @Roles(Role.OWNER)
  @Get("vehicles")
  getVehicles(@CurrentUser() user: AuthUser) {
    return this.ownerService.getVehicles(user.sub);
  }

  @Roles(Role.OWNER)
  @Post("vehicles")
  createVehicle(@CurrentUser() user: AuthUser, @Body() dto: CreateMyVehicleDto) {
    return this.ownerService.createVehicle(user.sub, dto);
  }

  @Roles(Role.OWNER)
  @Delete("vehicles/:id")
  deleteVehicle(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.ownerService.deleteVehicle(user.sub, id);
  }

  // ---- Owner: parcels (read-only; security logs/collects) ----

  @Roles(Role.OWNER)
  @Get("parcels")
  getParcels(@CurrentUser() user: AuthUser) {
    return this.ownerService.getParcels(user.sub);
  }

  // ---- Owner: household (FAMILY members) ----

  @Roles(Role.OWNER)
  @Get("household")
  getHousehold(@CurrentUser() user: AuthUser) {
    return this.ownerService.getHousehold(user.sub);
  }

  @Roles(Role.OWNER)
  @Post("household")
  inviteHouseholdMember(@CurrentUser() user: AuthUser, @Body() dto: InviteHouseholdMemberDto) {
    return this.ownerService.inviteHouseholdMember(user.sub, dto);
  }

  @Roles(Role.OWNER)
  @Patch("household/:id/permissions")
  updateHouseholdPermissions(
    @CurrentUser() user: AuthUser,
    @Param("id") id: string,
    @Body() dto: UpdateHouseholdPermissionsDto
  ) {
    return this.ownerService.updateHouseholdPermissions(user.sub, id, dto);
  }

  @Roles(Role.OWNER)
  @Delete("household/:id")
  removeHouseholdMember(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.ownerService.removeHouseholdMember(user.sub, id);
  }

  // ---- Owner: confirm a finished task ----

  @Roles(Role.OWNER)
  @Post("tasks/:id/confirm")
  confirmTask(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() dto: ConfirmTaskDto) {
    return this.ownerService.confirmTask(user.sub, id, dto.rating);
  }

  // ---- Worker: tasks ----

  @Roles(Role.WORKER)
  @Get("tasks")
  getTasks(@CurrentUser() user: AuthUser, @Query("status") status?: "active" | "all") {
    return this.workerService.getTasks(user.sub, status === "all" ? "all" : "active");
  }

  @Roles(Role.WORKER)
  @Post("tasks/:id/start")
  startTask(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() dto: StartTaskDto) {
    return this.workerService.startTask(user.sub, id, dto);
  }

  @Roles(Role.WORKER)
  @Post("tasks/:id/end")
  endTask(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() dto: EndTaskDto) {
    return this.workerService.endTask(user.sub, id, dto);
  }

  @Roles(Role.WORKER)
  @Post("tasks/:id/notes")
  addTaskNote(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() dto: TaskNoteDto) {
    return this.workerService.addTaskNote(user.sub, id, dto);
  }

  @Roles(Role.WORKER)
  @Post("tasks/:id/location")
  recordTaskLocation(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() dto: TaskLocationDto) {
    return this.workerService.recordTaskLocation(user.sub, id, dto);
  }

  @Roles(Role.WORKER)
  @Get("shifts")
  getWorkerShifts(@CurrentUser() user: AuthUser) {
    return this.workerService.getShifts(user.sub);
  }

  @Roles(Role.WORKER)
  @Get("performance")
  getWorkerPerformance(@CurrentUser() user: AuthUser) {
    return this.workerService.getPerformance(user.sub);
  }

  @Roles(Role.WORKER)
  @Post("offline-sync")
  syncOffline(@CurrentUser() user: AuthUser, @Body() dto: OfflineSyncDto) {
    return this.workerService.syncOffline(user.sub, dto.operations);
  }

  // ---- Worker: attendance ----

  @Roles(Role.WORKER)
  @Get("attendance")
  getAttendance(@CurrentUser() user: AuthUser) {
    return this.workerService.getAttendance(user.sub);
  }

  @Roles(Role.WORKER)
  @Post("attendance/check-in")
  checkIn(@CurrentUser() user: AuthUser, @Body() dto: GeoPointDto) {
    return this.workerService.checkIn(user.sub, dto);
  }

  @Roles(Role.WORKER)
  @Post("attendance/check-out")
  checkOut(@CurrentUser() user: AuthUser, @Body() dto: GeoPointDto) {
    return this.workerService.checkOut(user.sub, dto);
  }
}
