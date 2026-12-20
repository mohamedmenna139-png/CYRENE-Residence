import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Patch, ForbiddenException, ConflictException } from '@nestjs/common';
import { IsEmail, IsString, Length, Matches, IsOptional, IsIn, IsArray, ArrayMaxSize } from 'class-validator';
import { Role, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/audit/audit.service';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
class ProfileDto {
 @IsString() @Length(2,150) fullName!: string;
 @IsEmail() @Length(3,254) email!: string;
 @Matches(/^\+?[0-9]{10,15}$/) phone!: string;
 @IsOptional() @IsString() @Length(1,100) specialty?: string;
 @IsOptional() @IsArray() @ArrayMaxSize(30) @IsString({each:true}) @Length(1,100,{each:true}) skills?: string[];
 @IsOptional() @IsIn(['ACTIVE','SUSPENDED']) status?: 'ACTIVE'|'SUSPENDED';
}
const account = {id:true,email:true,phone:true,status:true,createdAt:true} as const;
@Roles(Role.ADMIN)
@Controller('records')
export class RecordsController {
 constructor(private readonly db: PrismaService, private readonly audit: AuditService) {}
 private async admin(id:string) { if(!await this.db.user.findFirst({where:{id,role:Role.ADMIN,status:'ACTIVE'},select:{id:true}})) throw new ForbiddenException('Active administrator required'); }
 @Get('owners/:id') async owner(@Param('id') id:string,@CurrentUser() actor:{sub:string}) {
  await this.admin(actor.sub);
  const row=await this.db.owner.findUnique({where:{id},select:{id:true,fullName:true,user:{select:account},units:{include:{ownership:{orderBy:{validFrom:'desc'},include:{owner:{select:{fullName:true}}}}}},vehicles:true,household:{select:{id:true,fullName:true,relationship:true}},serviceRequests:{take:100,orderBy:{scheduledAt:'desc'},include:{serviceType:true,task:{include:{unit:true,worker:{select:{fullName:true}}}}}},complaints:{take:100,orderBy:{createdAt:'desc'}},appointments:{take:100,orderBy:{requestedAt:'desc'}},qrInvites:{take:100,orderBy:{validFrom:'desc'}},parcels:{take:100,orderBy:{receivedAt:'desc'}},facilityBookings:{take:100,orderBy:{startsAt:'desc'},include:{facility:true}},payments:{take:100,orderBy:{dueDate:'desc'}}}});
  if(!row) throw new NotFoundException('Owner not found'); return row;
 }
 @Get('workers/:id') async worker(@Param('id') id:string,@CurrentUser() actor:{sub:string}) {
  await this.admin(actor.sub);
  const row=await this.db.worker.findUnique({where:{id},select:{id:true,fullName:true,phone:true,specialty:true,skills:true,status:true,user:{select:account},attendance:{take:200,orderBy:{checkInAt:'desc'}},tasks:{take:100,orderBy:{serviceRequest:{scheduledAt:'desc'}},include:{unit:true,serviceRequest:{include:{serviceType:true,owner:{select:{fullName:true}}}}}}}});
  if(!row) throw new NotFoundException('Worker not found'); return row;
 }
 @Patch(':kind/:id') async update(@Param('kind') kind:string,@Param('id') id:string,@Body() dto:ProfileDto,@CurrentUser() actor:{sub:string}) {
  await this.admin(actor.sub);
  if(kind!=='owners'&&kind!=='workers') throw new NotFoundException('Unknown record');
  const fullName=dto.fullName.trim(), email=dto.email.trim().toLowerCase();
  if(fullName.length<2) throw new BadRequestException('Full name required');
  if(kind==='workers'&&!dto.specialty?.trim()) throw new BadRequestException('Specialty required');
  try { await this.db.$transaction(async tx=>{
   const row=kind==='owners'?await tx.owner.findUnique({where:{id}}):await tx.worker.findUnique({where:{id}});
   if(!row) throw new NotFoundException('Record not found');
   const user=await tx.user.findUniqueOrThrow({where:{id:row.userId}});
   if(await tx.user.findFirst({where:{email:{equals:email,mode:'insensitive'},id:{not:user.id}}})) throw new ConflictException('Email already in use');
   await tx.user.update({where:{id:user.id},data:{email,phone:dto.phone,status:dto.status}});
   if(kind==='owners') await tx.owner.update({where:{id},data:{fullName}});
   else await tx.worker.update({where:{id},data:{fullName,phone:dto.phone,specialty:dto.specialty?.trim(),skills:dto.skills===undefined?undefined:[...new Set(dto.skills.map(s=>s.trim()).filter(Boolean))],status:dto.status==='SUSPENDED'?'SUSPENDED':dto.status==='ACTIVE'&&user.status==='SUSPENDED'?'ACTIVE':undefined}});
   if(user.email!==email||dto.status==='SUSPENDED') await tx.session.updateMany({where:{userId:user.id,revokedAt:null},data:{revokedAt:new Date()}});
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable}); } catch(e) { if(e instanceof Prisma.PrismaClientKnownRequestError&&['P2002','P2034'].includes(e.code)) throw new ConflictException('Record changed or email already in use; refresh and retry'); throw e; }
  await this.audit.log({actorId:actor.sub,action:'records.update',entityType:kind==='owners'?'Owner':'Worker',entityId:id,outcome:'SUCCESS'});
  return {success:true};
 }
}
