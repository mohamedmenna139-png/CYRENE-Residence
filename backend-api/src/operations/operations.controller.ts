import { Body, Controller, Delete, Get, Param, Post, BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { IsString, IsIn, IsOptional, IsISO8601, Length } from 'class-validator';
import { Role, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/audit/audit.service';
import { PushService } from '../common/push/push.service';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
class AssignmentDto {
  @IsString() workerId!: string;
  @IsString() unitId!: string;
}
class UnitDto {
  @IsIn(['APARTMENT','STUDIO','UNIT','VILLA']) type!: 'APARTMENT'|'STUDIO'|'UNIT'|'VILLA';
  @IsString() @Length(1,100) number!: string;
  @IsOptional() @IsString() @Length(1,100) block?: string;
  @IsOptional() @IsString() @Length(1,100) building?: string;
  @IsOptional() @IsISO8601() purchasedAt?: string;
  @IsOptional() @IsISO8601() deliveredAt?: string;
}
class ContentDto { @IsString() @Length(1,3000) content!: string; }
type Actor = {sub:string; role:Role};
@Controller('operations')
export class OperationsController {
  constructor(private readonly db: PrismaService, private readonly audit: AuditService, private readonly push: PushService) {}
  @Roles(Role.ADMIN)
  @Get('maintenance')
  maintenance() {
    return this.db.serviceRequest.findMany({include:{owner:{select:{id:true,fullName:true,units:true}},serviceType:true,task:{include:{worker:{select:{id:true,fullName:true}},unit:true}}},orderBy:{scheduledAt:'desc'},take:200});
  }
  @Roles(Role.ADMIN)
  @Post('maintenance/:id/assign')
  async assign(@Param('id') id:string,@Body() dto:AssignmentDto,@CurrentUser() actor:Actor) {
    const task = await this.db.$transaction(async tx=>{
      const request=await tx.serviceRequest.findUnique({where:{id},include:{task:true}});
      if(!request) throw new NotFoundException('Request not found');
      if(request.status!=='PENDING' || request.task) throw new BadRequestException('Only unassigned pending requests can be assigned');
      const unit=await tx.unit.findUnique({where:{id:dto.unitId}});
      if(!unit || unit.ownerId!==request.ownerId) throw new BadRequestException('Unit must belong to request owner');
      const worker=await tx.worker.findUnique({where:{id:dto.workerId},include:{user:{select:{status:true}}}});
      if(!worker || worker.status!=='ACTIVE' || worker.user.status!=='ACTIVE') throw new BadRequestException('Worker must be active');
      const updated=await tx.serviceRequest.updateMany({where:{id,status:'PENDING'},data:{status:'ASSIGNED'}});
      if(updated.count!==1) throw new BadRequestException('Request already changed');
      return tx.task.create({data:{serviceRequestId:id,unitId:dto.unitId,workerId:dto.workerId}});
    },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
    await this.audit.log({actorId:actor.sub,action:'operations.assign',entityType:'Task',entityId:task.id,outcome:'SUCCESS'});
    const worker = await this.db.worker.findUnique({ where: { id: dto.workerId }, select: { userId: true } });
    if (worker) await this.push.sendToUser(worker.userId, 'مهمة جديدة من إدارة سايرين', 'تم إسناد مهمة جديدة إليك. افتح التطبيق لمراجعة التفاصيل.', { type: 'task_assigned', taskId: task.id });
    return task;
  }
  @Roles(Role.ADMIN)
  @Post('owners/:id/units')
  async addUnit(@Param('id') ownerId:string,@Body() dto:UnitDto,@CurrentUser() actor:Actor) {
    const unit=await this.db.$transaction(async tx=>{
      if(!await tx.owner.findUnique({where:{id:ownerId}})) throw new NotFoundException('Owner not found');
      const number=dto.number.trim(), block=dto.block?.trim()||null, building=dto.building?.trim()||null;
      if(!number) throw new BadRequestException('Unit number required');
      if(await tx.unit.findFirst({where:{number,block,building,type:dto.type}})) throw new BadRequestException('Matching unit already exists');
      const row=await tx.unit.create({data:{ownerId,number,block,building,type:dto.type}});
      await tx.ownership.create({data:{unitId:row.id,ownerId,purchasedAt:dto.purchasedAt?new Date(dto.purchasedAt):undefined,deliveredAt:dto.deliveredAt?new Date(dto.deliveredAt):undefined}});
      return row;
    },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
    await this.audit.log({actorId:actor.sub,action:'operations.add_unit',entityType:'Unit',entityId:unit.id,outcome:'SUCCESS'});
    return unit;
  }
  private async owner(userId:string) {
    const owner=await this.db.owner.findUnique({where:{userId},select:{id:true}});
    if(!owner) throw new ForbiddenException('Owner profile required');
    return owner.id;
  }
  @Roles(Role.ADMIN,Role.OWNER)
  @Get('community')
  posts() {return this.db.communityPost.findMany({where:{hidden:false},include:{owner:{select:{fullName:true}},comments:{orderBy:{createdAt:'asc'}}},orderBy:{createdAt:'desc'},take:100});}
  @Roles(Role.OWNER)
  @Post('community')
  async post(@Body() dto:ContentDto,@CurrentUser() actor:Actor) {
    const content=dto.content.trim(); if(!content) throw new BadRequestException('Content required');
    return this.db.communityPost.create({data:{ownerId:await this.owner(actor.sub),content}});
  }
  @Roles(Role.OWNER)
  @Post('community/:id/comments')
  async comment(@Param('id') postId:string,@Body() dto:ContentDto,@CurrentUser() actor:Actor) {
    const content=dto.content.trim(); if(!content) throw new BadRequestException('Content required');
    if(!await this.db.communityPost.findFirst({where:{id:postId,hidden:false}})) throw new NotFoundException('Post not found');
    return this.db.communityComment.create({data:{postId,ownerId:await this.owner(actor.sub),content}});
  }
  @Roles(Role.ADMIN)
  @Delete('community/:id')
  async remove(@Param('id') id:string,@CurrentUser() actor:Actor) {
    await this.db.$transaction(async tx=>{
      if(!await tx.communityPost.findUnique({where:{id}})) throw new NotFoundException('Post not found');
      await tx.communityComment.deleteMany({where:{postId:id}});
      await tx.communityPost.delete({where:{id}});
    });
    await this.audit.log({actorId:actor.sub,action:'operations.community.remove',entityType:'CommunityPost',entityId:id,outcome:'SUCCESS'});
    return {success:true};
  }
  @Roles(Role.ADMIN)
  @Delete('community/comments/:id')
  async removeComment(@Param('id') id:string,@CurrentUser() actor:Actor) {
    if(!await this.db.communityComment.findUnique({where:{id}})) throw new NotFoundException('Comment not found');
    await this.db.communityComment.delete({where:{id}});
    await this.audit.log({actorId:actor.sub,action:'operations.community.remove_comment',entityType:'CommunityComment',entityId:id,outcome:'SUCCESS'});
    return {success:true};
  }
}
