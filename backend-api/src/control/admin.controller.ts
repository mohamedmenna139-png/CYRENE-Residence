import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { Role } from '@prisma/client';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AdminService } from './admin.service';

class PhotoDto { @IsOptional() @IsString() @MaxLength(200) url?: string | null; }
class AccountStatusDto { @IsIn(['ACTIVE', 'SUSPENDED']) status!: 'ACTIVE' | 'SUSPENDED'; }

/** Read models for the admin web. ADMIN only; JwtAuthGuard already rejects suspended accounts. */
@Roles(Role.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}
  @Get('command-center') commandCenter() { return this.admin.commandCenter(); }
  @Get('search') search(@Query('q') q: string) { return this.admin.search(q); }
  @Get('reports') reports(@Query('from') from?: string, @Query('to') to?: string) { return this.admin.reports(from, to); }
  @Get('owners/:id') owner(@Param('id') id: string) { return this.admin.ownerProfile(id); }
  @Get('units/:id') unit(@Param('id') id: string) { return this.admin.unitProfile(id); }
  @Get('tasks/:id') task(@Param('id') id: string) { return this.admin.taskDetail(id); }
  @Get('staff/:kind/:id') staff(@Param('kind') kind: string, @Param('id') id: string) { return this.admin.staffProfile(kind, id); }
  @Patch('profiles/:kind/:id/photo') photo(@Param('kind') kind: string, @Param('id') id: string, @Body() dto: PhotoDto, @CurrentUser() a: { sub: string }) { return this.admin.setPhoto(kind, id, dto.url || null, a.sub); }
  @Patch('accounts/:kind/:id/status') status(@Param('kind') kind: string, @Param('id') id: string, @Body() dto: AccountStatusDto, @CurrentUser() a: { sub: string }) { return this.admin.setAccountStatus(kind, id, dto.status, a.sub); }
}
