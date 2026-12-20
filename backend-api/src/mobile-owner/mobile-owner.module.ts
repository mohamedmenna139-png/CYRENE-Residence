import { Module } from '@nestjs/common';
import { MobileOwnerController } from './mobile-owner.controller';
import { MobileOwnerService } from './mobile-owner.service';
@Module({controllers:[MobileOwnerController],providers:[MobileOwnerService]})
export class MobileOwnerModule{}
