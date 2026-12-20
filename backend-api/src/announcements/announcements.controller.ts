import { Body, Controller, Get, Post } from "@nestjs/common";
import { Role } from "@prisma/client";
import { AnnouncementsService } from "./announcements.service";
import { CreateAnnouncementDto } from "./dto/create-announcement.dto";
import { Roles } from "../auth/decorators/roles.decorator";

@Controller("announcements")
export class AnnouncementsController {
  constructor(private readonly announcementsService: AnnouncementsService) {}

  // Intentionally open to every authenticated role (no @Roles): announcements
  // are shared reading for Owner/Worker/Security/Family/Admin alike.
  @Get()
  list() {
    return this.announcementsService.list();
  }

  @Roles(Role.ADMIN)
  @Post()
  create(@Body() dto: CreateAnnouncementDto) {
    return this.announcementsService.create(dto);
  }
}
