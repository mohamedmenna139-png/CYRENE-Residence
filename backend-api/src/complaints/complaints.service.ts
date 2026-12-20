import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { UpdateComplaintDto } from "./dto/update-complaint.dto";

@Injectable()
export class ComplaintsService {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.complaint.findMany({
      include: { owner: true },
      orderBy: { createdAt: "desc" },
    });
  }

  update(id: string, dto: UpdateComplaintDto) {
    return this.prisma.complaint.update({
      where: { id },
      data: { status: dto.status, response: dto.response },
    });
  }
}
