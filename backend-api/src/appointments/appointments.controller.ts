import { Body, Controller, Get, Param, Patch, Query } from "@nestjs/common";
import { Role } from "@prisma/client";
import { AppointmentsService } from "./appointments.service";
import { UpdateAppointmentDto } from "./dto/update-appointment.dto";
import { Roles } from "../auth/decorators/roles.decorator";

// Cross-owner appointment calendar + confirm/reject is admin-only until
// V3.1 adds a real "book my own appointment" owner-scoped endpoint.
@Roles(Role.ADMIN)
@Controller("appointments")
export class AppointmentsController {
  constructor(private readonly appointmentsService: AppointmentsService) {}

  @Get()
  list(@Query("upcoming") upcoming?: string) {
    return this.appointmentsService.list(upcoming === "true");
  }

  @Patch(":id")
  updateStatus(@Param("id") id: string, @Body() dto: UpdateAppointmentDto) {
    return this.appointmentsService.updateStatus(id, dto);
  }
}
