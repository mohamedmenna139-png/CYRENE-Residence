import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { CreateAnnouncementDto } from "./dto/create-announcement.dto";

@Injectable()
export class AnnouncementsService {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.announcement.findMany({ orderBy: { publishedAt: "desc" } });
  }

  create(dto: CreateAnnouncementDto) {
    return this.prisma.announcement.create({ data: dto });
  }
}
