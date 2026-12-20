import { Module } from "@nestjs/common";
import { MobileConnectController } from "./mobile-connect.controller";
import { MobileConnectService } from "./mobile-connect.service";

@Module({ controllers: [MobileConnectController], providers: [MobileConnectService] })
export class MobileConnectModule {}
