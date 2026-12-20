import type { Row } from "@/hooks/useControl";

/** Same rule as AdminService.taskState on the server: one derived state per request for filters and badges. */
export function requestState(r: Row): string {
  if (r.status === "COMPLETED" || r.status === "CANCELLED") return r.status;
  if (r.approvalStatus === "PENDING") return "AWAITING_APPROVAL";
  if (r.approvalStatus === "REJECTED") return "RETURNED";
  if (r.delayed) return "DELAYED";
  return r.status;
}

export const STATES = ["PENDING", "ASSIGNED", "IN_PROGRESS", "AWAITING_APPROVAL", "RETURNED", "DELAYED", "COMPLETED", "CANCELLED"] as const;
export const PRIORITY_RANK: Record<string, number> = { URGENT: 0, HIGH: 1, NORMAL: 2, LOW: 3 };
