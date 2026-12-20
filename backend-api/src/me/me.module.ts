import { Module } from "@nestjs/common";
import { MeController } from "./me.controller";
import { MeOwnerService } from "./me-owner.service";
import { MeWorkerService } from "./me-worker.service";

@Module({
  controllers: [MeController],
  providers: [MeOwnerService, MeWorkerService],
})
export class MeModule {}
