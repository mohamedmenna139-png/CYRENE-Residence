import { Body, Controller, Get, Param, Patch } from "@nestjs/common";
import { Role } from "@prisma/client";
import { ComplaintsService } from "./complaints.service";
import { UpdateComplaintDto } from "./dto/update-complaint.dto";
import { Roles } from "../auth/decorators/roles.decorator";

// Cross-owner complaint list + resolution is admin-only until V3.1 adds a
// real "my own complaints" owner-scoped read and a "file a complaint" write.
@Roles(Role.ADMIN)
@Controller("complaints")
export class ComplaintsController {
  constructor(private readonly complaintsService: ComplaintsService) {}

  @Get()
  list() {
    return this.complaintsService.list();
  }

  @Patch(":id")
  update(@Param("id") id: string, @Body() dto: UpdateComplaintDto) {
    return this.complaintsService.update(id, dto);
  }
}
