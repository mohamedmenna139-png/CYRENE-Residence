import { ControlModule } from "./control/control.module";
import { Module } from "@nestjs/common";
import { MobileOwnerModule } from "./mobile-owner/mobile-owner.module";
import { MobileConnectModule } from "./mobile-connect/mobile-connect.module";
import { ResidentLiveModule } from "./resident-live/resident-live.module";
import { ConfigModule } from "@nestjs/config";
import { PrismaModule } from "./prisma/prisma.module";
import { CommonModule } from "./common/common.module";
import { AuthModule } from "./auth/auth.module";
import { OwnersModule } from "./owners/owners.module";
import { ServicesModule } from "./services/services.module";
import { AnnouncementsModule } from "./announcements/announcements.module";
import { SecurityModule } from "./security/security.module";
import { ComplaintsModule } from "./complaints/complaints.module";
import { AppointmentsModule } from "./appointments/appointments.module";
import { AnalyticsModule } from "./analytics/analytics.module";
import { MeModule } from "./me/me.module";
import { WorkforceModule } from "./workforce/workforce.module";

import { OperationsModule } from './operations/operations.module';

import { ManagementModule } from './management/management.module';

import { RecordsModule } from './records/records.module';
import { NotificationsModule } from './notifications/notifications.module';
import { MediaModule } from './media/media.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    CommonModule,
    AuthModule,
    OwnersModule,
    ServicesModule,
    AnnouncementsModule,
    SecurityModule,
    ComplaintsModule,
    AppointmentsModule,
    AnalyticsModule,
    MeModule,
    WorkforceModule,
    OperationsModule,
    ManagementModule,
    RecordsModule,
    NotificationsModule,
    MediaModule,
    ResidentLiveModule,
    ControlModule,
    MobileOwnerModule,
    MobileConnectModule,
  ],
})
export class AppModule {}
