import { Body, Controller, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { IsLatitude, IsLongitude, IsNotEmpty, IsObject, IsOptional, IsString, MaxLength } from "class-validator";
import { Role } from "@prisma/client";
import { SecurityService } from "./security.service";
import { CreateQrInviteDto } from "./dto/create-qr-invite.dto";
import { VerifyQrDto } from "./dto/verify-qr.dto";
import { CreateVisitorDto } from "./dto/create-visitor.dto";
import { CreateIncidentDto } from "./dto/create-incident.dto";
import { ResolveIncidentDto } from "./dto/resolve-incident.dto";
import { CreateParcelDto } from "./dto/create-parcel.dto";
import { CollectParcelDto } from "./dto/collect-parcel.dto";
import { Roles } from "../auth/decorators/roles.decorator";
import { CurrentUser } from "../auth/decorators/current-user.decorator";

type AuthUser = { sub: string; role?: Role };
class CreateCheckpointDto { @IsString() @IsNotEmpty() @MaxLength(40) code!: string; @IsString() @IsNotEmpty() @MaxLength(120) name!: string; @IsString() @IsNotEmpty() @MaxLength(120) area!: string; @IsOptional() @IsString() @MaxLength(500) description?: string; }
class PatrolStartDto { @IsOptional() @IsString() @MaxLength(500) notes?: string; }
class CheckpointVisitDto { @IsOptional() @IsLatitude() lat?: number; @IsOptional() @IsLongitude() lng?: number; @IsOptional() @IsString() @MaxLength(1000) notes?: string; @IsOptional() @IsString() photoUrl?: string; }
class PatrolEndDto { @IsOptional() @IsString() @MaxLength(500) notes?: string; }
class HandoverDto { @IsString() @IsNotEmpty() @MaxLength(120) toName!: string; @IsString() @IsNotEmpty() @MaxLength(2000) notes!: string; @IsOptional() @IsObject() checklist?: Record<string, boolean>; }

// Gate operations: admin dashboard AND the security-staff app both need
// these reads/writes. Nothing here is owner-specific, so OWNER is excluded.
@Roles(Role.ADMIN, Role.SECURITY)
@Controller("security")
export class SecurityController {
  constructor(private readonly securityService: SecurityService) {}

  @Get("patrol/checkpoints")
  checkpoints() { return this.securityService.listCheckpoints(); }

  @Roles(Role.ADMIN)
  @Post("patrol/checkpoints")
  createCheckpoint(@Body() dto: CreateCheckpointDto, @CurrentUser() user: AuthUser) { return this.securityService.createCheckpoint(dto, user.sub); }

  @Get("patrols")
  myPatrols(@CurrentUser() user: AuthUser) { return user.role === Role.ADMIN ? this.securityService.allPatrols() : this.securityService.myPatrols(user.sub); }

  @Post("patrols/start")
  startPatrol(@CurrentUser() user: AuthUser, @Body() dto: PatrolStartDto) { return this.securityService.startPatrol(user.sub, dto.notes); }

  @Post("patrols/:id/checkpoints/:checkpointId/visit")
  visitCheckpoint(@CurrentUser() user: AuthUser, @Param("id") id: string, @Param("checkpointId") checkpointId: string, @Body() dto: CheckpointVisitDto) { return this.securityService.visitCheckpoint(user.sub, id, checkpointId, dto); }

  @Post("patrols/:id/end")
  endPatrol(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() dto: PatrolEndDto) { return this.securityService.endPatrol(user.sub, id, dto.notes); }

  @Get("shifts")
  @Roles(Role.ADMIN)
  allShifts() { return this.securityService.allShifts(); }

  @Get("shifts/mine")
  myShifts(@CurrentUser() user: AuthUser) { return this.securityService.getMyShifts(user.sub); }

  @Post("shifts/start")
  startShift(@CurrentUser() user: AuthUser) { return this.securityService.startShift(user.sub); }

  @Post("shifts/:id/handover")
  handoverShift(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() dto: HandoverDto) { return this.securityService.handoverShift(user.sub, id, dto); }

  @Get("visitor-logs")
  visitorLogs(@Query("today") today?: string) {
    return this.securityService.visitorLogs(today === "true");
  }

  @Post("visitors")
  logVisitor(@Body() dto: CreateVisitorDto, @CurrentUser() user: AuthUser) {
    return this.securityService.createVisitorLog(dto, user.sub);
  }

  @Patch("visitors/:id/exit")
  exitVisitor(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.securityService.exitVisitor(id, user.sub);
  }

  @Get("qr-invites")
  qrInvites() {
    return this.securityService.qrInvites();
  }

  @Post("qr-invites")
  createQrInvite(@Body() dto: CreateQrInviteDto, @CurrentUser() user: AuthUser) {
    return this.securityService.createQrInvite(dto, user.sub);
  }

  // The real scan flow: single-use, time-windowed, writes a VisitorLog.
  // Not a mock — see SecurityService.verifyQrInvite for why a repeat scan
  // fails loudly instead of being treated as a harmless retry.
  @Post("qr-invites/:id/verify")
  verifyQrInvite(@Param("id") id: string, @CurrentUser() user: AuthUser, @Body() dto: VerifyQrDto) {
    return this.securityService.verifyQrInvite(id, user.sub, dto);
  }

  @Get("vehicles/lookup")
  lookupVehicle(@Query("plate") plate: string) {
    return this.securityService.lookupVehicleByPlate(plate ?? "");
  }

  @Get("staff")
  staffOnDuty() {
    return this.securityService.staffOnDuty();
  }

  @Get("incidents/weekly-count")
  incidentsThisWeek() {
    return this.securityService.incidentsThisWeek();
  }

  @Get("incidents")
  listIncidents(@Query("status") status?: string) {
    return this.securityService.listIncidents(status);
  }

  @Post("incidents")
  createIncident(@CurrentUser() user: AuthUser, @Body() dto: CreateIncidentDto) {
    return this.securityService.createIncident(user.sub, dto);
  }

  // Resolution is admin triage, same convention as complaints/appointments.
  @Roles(Role.ADMIN)
  @Patch("incidents/:id/resolve")
  resolveIncident(@Param("id") id: string, @CurrentUser() user: AuthUser, @Body() dto: ResolveIncidentDto) {
    return this.securityService.resolveIncident(id, user.sub, dto);
  }

  @Get("parcels")
  listParcels(@Query("status") status?: string) {
    return this.securityService.listParcels(status);
  }

  @Post("parcels")
  createParcel(@CurrentUser() user: AuthUser, @Body() dto: CreateParcelDto) {
    return this.securityService.createParcel(user.sub, dto);
  }

  @Patch("parcels/:id/collect")
  collectParcel(@Param("id") id: string, @CurrentUser() user: AuthUser, @Body() dto: CollectParcelDto) {
    return this.securityService.collectParcel(id, user.sub, dto);
  }
}
