import { Module } from '@nestjs/common';
import { ControlController } from './control.controller';
import { ControlService } from './control.service';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
@Module({controllers:[ControlController,AdminController],providers:[ControlService,AdminService]})
export class ControlModule{}
