import { Module } from "@nestjs/common";
import { ResidentLiveController } from "./resident-live.controller";
import { ResidentLiveService } from "./resident-live.service";
@Module({controllers:[ResidentLiveController],providers:[ResidentLiveService]})
export class ResidentLiveModule {}
