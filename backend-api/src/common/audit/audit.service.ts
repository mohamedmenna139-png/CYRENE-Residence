import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";

export interface AuditEntry {
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  outcome: "SUCCESS" | "FAILURE";
  requestId?: string | null;
  /** Small, pre-redacted context only â€” never secrets, passwords, or full payloads. */
  safeMetadata?: Record<string, unknown>;
}

/**
 * Append-only audit trail. Writes are fire-and-forget from the caller's
 * perspective but never silently swallowed: a failure to write an audit row
 * is logged loudly, because a missing audit entry for a real action is a
 * compliance gap, not a performance nitpick. Deliberately NOT run inside the
 * same DB transaction as the business change it's recording â€” an audit write
 * failing should never roll back a successful login/status-change, and vice
 * versa a business failure is recorded as outcome: FAILURE, not skipped.
 */
@Injectable()
export class AuditService {
  private readonly logger = new Logger("Audit");

  constructor(private readonly prisma: PrismaService) {}

  async log(entry: AuditEntry): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          actorId: entry.actorId ?? null,
          action: entry.action,
          entityType: entry.entityType,
          entityId: entry.entityId ?? null,
          outcome: entry.outcome,
          requestId: entry.requestId ?? null,
          safeMetadata: entry.safeMetadata === undefined ? undefined : JSON.parse(JSON.stringify(entry.safeMetadata)),
        },
      });
    } catch (err) {
      this.logger.error(
        `Failed to write audit log for action=${entry.action} entity=${entry.entityType}/${entry.entityId}: ${err}`
      );
    }
  }
}
