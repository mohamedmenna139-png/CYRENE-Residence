import { Body, Controller, Get, Param, Patch, Post, Req } from '@nestjs/common';
import { Role } from '@prisma/client';
import type { Request } from 'express';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { MobileOwnerService } from './mobile-owner.service';
import { ActivateOwnerDto, MobileRequestDto, MobileReviewDto, MobileComplaintDto, MobileInviteDto } from './mobile-owner.dto';
type Actor={sub:string};
@Controller('mobile/owner')
@Roles(Role.OWNER)
export class MobileOwnerController{
 constructor(private readonly service:MobileOwnerService){}
 @Public() @Get('status') status(){return {ok:true,module:'mobile-owner',version:'4.1.1'};}
 @Public() @Post('activate') activate(@Body() dto:ActivateOwnerDto,@Req() req:Request){return this.service.activate(dto,req.ip??'unknown');}
 @Get('profile') profile(@CurrentUser() a:Actor){return this.service.profile(a.sub);}
 @Get('requests') requests(@CurrentUser() a:Actor){return this.service.requests(a.sub);}
 @Post('requests') createRequest(@CurrentUser() a:Actor,@Body() dto:MobileRequestDto){return this.service.createRequest(a.sub,dto);}
 @Post('tasks/:id/review') review(@CurrentUser() a:Actor,@Param('id') id:string,@Body() dto:MobileReviewDto){return this.service.review(a.sub,id,dto);}
 @Get('complaints') complaints(@CurrentUser() a:Actor){return this.service.complaints(a.sub);}
 @Post('complaints') createComplaint(@CurrentUser() a:Actor,@Body() dto:MobileComplaintDto){return this.service.createComplaint(a.sub,dto);}
 @Get('invites') invites(@CurrentUser() a:Actor){return this.service.invites(a.sub);}
 @Post('invites') createInvite(@CurrentUser() a:Actor,@Body() dto:MobileInviteDto){return this.service.createInvite(a.sub,dto);}
 @Patch('invites/:id/cancel') cancelInvite(@CurrentUser() a:Actor,@Param('id') id:string){return this.service.cancelInvite(a.sub,id);}
}
