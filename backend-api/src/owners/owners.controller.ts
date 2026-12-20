import { Body, Controller, Get, Param, Post } from "@nestjs/common";
import { Role } from "@prisma/client";
import { OwnersService } from "./owners.service";
import { CreateOwnerDto } from "./dto/create-owner.dto";
import { TransferUnitDto } from "./dto/transfer-unit.dto";
import { Roles } from "../auth/decorators/roles.decorator";
import { CurrentUser } from "../auth/decorators/current-user.decorator";

// The full owner roster (every owner, every unit) is admin-web management
// data, not something any owner/worker/security account should ever see a
// cross-section of. V3.1 adds the owner-scoped "my own profile" endpoints
// separately — this stays ADMIN-only.
@Roles(Role.ADMIN)
@Controller("owners")
export class OwnersController {
  constructor(private readonly ownersService: OwnersService) {}

  @Get()
  list() {
    return this.ownersService.list();
  }

  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.ownersService.findOne(id);
  }

  @Post()
  create(@Body() dto: CreateOwnerDto) {
    return this.ownersService.create(dto);
  }

  @Post("units/:unitId/transfer")
  transferUnit(
    @Param("unitId") unitId: string,
    @Body() dto: TransferUnitDto,
    @CurrentUser() user: { sub: string }
  ) {
    return this.ownersService.transferUnit(unitId, dto, user.sub);
  }
}
