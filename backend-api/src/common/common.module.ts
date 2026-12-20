import { Global, Module } from "@nestjs/common";
import { AuditService } from "./audit/audit.service";
import { LoginThrottleService } from "./security/login-throttle.service";
import { PushService } from "./push/push.service";

@Global()
@Module({
  providers: [AuditService, LoginThrottleService, PushService],
  exports: [AuditService, LoginThrottleService, PushService],
})
export class CommonModule {}
