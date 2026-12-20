import { Body, Controller, Delete, Post } from "@nestjs/common";
import { IsIn, IsNotEmpty, IsString, MaxLength } from "class-validator";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { PrismaService } from "../prisma/prisma.service";
import { Roles } from "../auth/decorators/roles.decorator";
import { Role } from "@prisma/client";

class RegisterDeviceDto {
  @IsString() @IsNotEmpty() @MaxLength(4096) token!: string;
  @IsIn(["android", "ios", "web"]) platform!: string;
}
class RemoveDeviceDto { @IsString() @IsNotEmpty() @MaxLength(4096) token!: string; }
type Actor = { sub: string };

@Roles(Role.ADMIN, Role.OWNER, Role.WORKER, Role.SECURITY, Role.FAMILY)
@Controller("notifications")
export class NotificationsController {
  constructor(private readonly prisma: PrismaService) {}

  @Post("devices")
  async register(@CurrentUser() actor: Actor, @Body() dto: RegisterDeviceDto) {
    const device = await this.prisma.pushDeviceToken.upsert({
      where: { token: dto.token },
      create: { userId: actor.sub, token: dto.token, platform: dto.platform, lastSeenAt: new Date() },
      update: { userId: actor.sub, platform: dto.platform, lastSeenAt: new Date() },
      select: { id: true, platform: true, lastSeenAt: true },
    });
    return { registered: true, device };
  }

  @Delete("devices")
  async unregister(@CurrentUser() actor: Actor, @Body() dto: RemoveDeviceDto) {
    const result = await this.prisma.pushDeviceToken.deleteMany({ where: { userId: actor.sub, token: dto.token } });
    return { removed: result.count > 0 };
  }
}
