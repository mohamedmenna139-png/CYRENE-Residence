import { Injectable } from "@nestjs/common";

interface Attempt {
  failures: number;
  firstFailureAt: number;
  blockedUntil?: number;
}

/**
 * In-memory brute-force guard, keyed by the ACCOUNT (normalized email), not
 * by IP — credential stuffing spreads across IPs, so an IP-only limiter is
 * easy to route around (see auth-and-authorization's anti-pattern list).
 * This is a deliberate v1 tradeoff: in-memory means it resets on restart and
 * doesn't share state across multiple instances. Fine for a single-instance
 * deployment (which is what this compound runs today); if the API is ever
 * scaled horizontally, this must move to Redis before it's trustworthy.
 */
@Injectable()
export class LoginThrottleService {
  private readonly attempts = new Map<string, Attempt>();
  private readonly maxFailures = 5;
  private readonly windowMs = 15 * 60 * 1000;
  private readonly blockMs = 15 * 60 * 1000;

  private key(email: string): string {
    return email.trim().toLowerCase();
  }

  isBlocked(email: string): boolean {
    const attempt = this.attempts.get(this.key(email));
    return !!attempt?.blockedUntil && attempt.blockedUntil > Date.now();
  }

  recordFailure(email: string): void {
    const k = this.key(email);
    const now = Date.now();
    const existing = this.attempts.get(k);

    if (!existing || now - existing.firstFailureAt > this.windowMs) {
      this.attempts.set(k, { failures: 1, firstFailureAt: now });
      return;
    }

    const failures = existing.failures + 1;
    const blockedUntil = failures >= this.maxFailures ? now + this.blockMs : undefined;
    this.attempts.set(k, { failures, firstFailureAt: existing.firstFailureAt, blockedUntil });
  }

  recordSuccess(email: string): void {
    this.attempts.delete(this.key(email));
  }
}
