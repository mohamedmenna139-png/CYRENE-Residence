import { Body, Controller, Get, Param, Patch, Post } from "@nestjs/common";
import { Role } from "@prisma/client";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { Roles } from "../auth/decorators/roles.decorator";
import { CheckCaseDto, ContentDto, CreateCaseDto, PublishDto, ReviewCaseDto } from "./resident-live.dto";
import { ResidentLiveService } from "./resident-live.service";

type Actor = {sub:string;role:Role};
@Controller("resident-live")
export class ResidentLiveController {
  constructor(private readonly service:ResidentLiveService){}
  @Roles(Role.ADMIN) @Get("admin/cases") adminCases(@CurrentUser() a:Actor){return this.service.list(a);}
  @Roles(Role.ADMIN) @Get("admin/content") adminContent(@CurrentUser() a:Actor){return this.service.content(a,true);}
  @Roles(Role.ADMIN) @Post("admin/content") create(@CurrentUser() a:Actor,@Body() dto:ContentDto){return this.service.createContent(a,dto);}
  @Roles(Role.ADMIN) @Patch("admin/content/:id") publish(@CurrentUser() a:Actor,@Param("id") id:string,@Body() dto:PublishDto){return this.service.publish(a,id,dto.published);}
  @Roles(Role.ADMIN) @Patch("admin/cases/:id") review(@CurrentUser() a:Actor,@Param("id") id:string,@Body() dto:ReviewCaseDto){return this.service.review(a,id,dto);}
  @Roles(Role.ADMIN) @Get("admin/security-staff") staff(@CurrentUser() a:Actor){return this.service.securityStaff(a);}
  @Roles(Role.OWNER) @Get("content") content(@CurrentUser() a:Actor){return this.service.content(a);}
  @Roles(Role.OWNER) @Get("cases") cases(@CurrentUser() a:Actor){return this.service.list(a);}
  @Roles(Role.OWNER) @Post("cases") submit(@CurrentUser() a:Actor,@Body() dto:CreateCaseDto){return this.service.createCase(a,dto);}
  @Roles(Role.OWNER) @Patch("cases/:id/cancel") cancel(@CurrentUser() a:Actor,@Param("id") id:string){return this.service.cancelByOwner(a,id);}
  @Roles(Role.SECURITY) @Get("security/cases") securityCases(@CurrentUser() a:Actor){return this.service.list(a);}
  @Roles(Role.SECURITY) @Post("security/cases/:id/check") check(@CurrentUser() a:Actor,@Param("id") id:string,@Body() dto:CheckCaseDto){return this.service.check(a,id,dto);}
}
