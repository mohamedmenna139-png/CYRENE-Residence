import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { UpdateAppointmentDto } from "./dto/update-appointment.dto";

@Injectable()
export class AppointmentsService {
  constructor(private readonly prisma: PrismaService) {}

  list(upcoming: boolean) {
    return this.prisma.appointment.findMany({
      where: upcoming ? { requestedAt: { gte: new Date() } } : {},
      include: { owner: true },
      orderBy: { requestedAt: "asc" },
    });
  }

  updateStatus(id: string, dto: UpdateAppointmentDto) {
    return this.prisma.appointment.update({
      where: { id },
      data: { status: dto.status },
    });
  }
}
