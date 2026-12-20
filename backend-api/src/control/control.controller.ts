import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { Role } from '@prisma/client';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { ControlService } from './control.service';
@Roles(Role.ADMIN)
@Controller('control')
export class ControlController {
 constructor(private readonly control:ControlService){}
 @Get('dashboard') dashboard(){return this.control.dashboard();}
 @Get(':kind') list(@Param('kind') kind:string,@CurrentUser() a:{sub:string}){return this.control.list(kind,a.sub);}
 @Post(':kind/preview') preview(@Param('kind') kind:string,@Body() d:{rows:Record<string,unknown>[]}){return this.control.preview(kind,d.rows);}
 @Post(':kind/import') commit(@Param('kind') kind:string,@Body() d:{rows:Record<string,unknown>[]},@CurrentUser() a:{sub:string}){return this.control.commit(kind,d.rows,a.sub);}
 @Post(':kind') create(@Param('kind') kind:string,@Body() d:Record<string,unknown>,@CurrentUser() a:{sub:string}){return this.control.write(kind,d,a.sub);}
 @Patch('invitations/:id/cancel') cancel(@Param('id') id:string,@CurrentUser() a:{sub:string}){return this.control.cancelInvite(id,a.sub);}
 @Patch(':kind/:id/password') reset(@Param('kind') kind:string,@Param('id') id:string,@Body() d:{password:string},@CurrentUser() a:{sub:string}){return this.control.reset(kind,id,d.password,a.sub);}
 @Patch(':kind/:id') update(@Param('kind') kind:string,@Param('id') id:string,@Body() d:Record<string,unknown>,@CurrentUser() a:{sub:string}){return this.control.write(kind,d,a.sub,id);}
}
