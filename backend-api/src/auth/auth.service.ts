import { ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { User } from "@prisma/client";
import * as bcrypt from "bcryptjs";
import { createHash, randomBytes } from "crypto";
import { AuditService } from "../common/audit/audit.service";
import { LoginThrottleService } from "../common/security/login-throttle.service";
import { PrismaService } from "../prisma/prisma.service";
import { UserStatusDto } from "./dto/update-user-status.dto";

const ACCESS_TOKEN_TTL = "15m";
const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export interface RequestMeta {
  userAgent?: string;
  ipAddress?: string;
  requestId?: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly audit: AuditService,
    private readonly loginThrottle: LoginThrottleService
  ) {}

  private hashRefreshToken(token: string): string {
    return createHash("sha256").update(token).digest("hex");
  }

  private signAccessToken(user: Pick<User, "id" | "email" | "role">): string {
    return this.jwtService.sign(
      { sub: user.id, email: user.email, role: user.role },
      { expiresIn: ACCESS_TOKEN_TTL }
    );
  }

  private async issueRefreshToken(userId: string, meta: RequestMeta): Promise<string> {
    const token = randomBytes(32).toString("base64url");
    await this.prisma.session.create({
      data: {
        userId,
        refreshTokenHash: this.hashRefreshToken(token),
        userAgent: meta.userAgent,
        ipAddress: meta.ipAddress,
        expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
      },
    });
    return token;
  }

  async login(email: string, password: string, meta: RequestMeta) {
    if (this.loginThrottle.isBlocked(email)) {
      throw new UnauthorizedException("Too many failed attempts. Try again in a few minutes.");
    }

    const user = await this.prisma.user.findUnique({ where: { email } });
    const passwordMatches = user ? await bcrypt.compare(password, user.password) : false;

    if (!user || !passwordMatches) {
      this.loginThrottle.recordFailure(email);
      await this.audit.log({
        actorId: user?.id,
        action: "auth.login",
        entityType: "User",
        entityId: user?.id,
        outcome: "FAILURE",
        requestId: meta.requestId,
        safeMetadata: { email },
      });
      throw new UnauthorizedException("Invalid email or password");
    }

    if (user.status !== "ACTIVE") {
      this.loginThrottle.recordFailure(email);
      await this.audit.log({
        actorId: user.id,
        action: "auth.login",
        entityType: "User",
        entityId: user.id,
        outcome: "FAILURE",
        requestId: meta.requestId,
        safeMetadata: { reason: "account_suspended" },
      });
      throw new ForbiddenException("This account has been suspended");
    }

    this.loginThrottle.recordSuccess(email);

    const accessToken = this.signAccessToken(user);
    const refreshToken = await this.issueRefreshToken(user.id, meta);

    await this.audit.log({
      actorId: user.id,
      action: "auth.login",
      entityType: "User",
      entityId: user.id,
      outcome: "SUCCESS",
      requestId: meta.requestId,
    });

    return {
      token: accessToken, // kept for the existing admin-web client, which reads this field today
      accessToken,
      refreshToken,
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      mustChangePassword: user.mustChangePassword,
      user: { id: user.id, email: user.email, role: user.role },
    };
  }

  async refresh(refreshToken: string | undefined, meta: RequestMeta) {
    if (!refreshToken) {
      throw new UnauthorizedException("No refresh token provided");
    }

    const hash = this.hashRefreshToken(refreshToken);
    const session = await this.prisma.session.findFirst({
      where: { refreshTokenHash: hash },
      include: { user: true },
    });

    if (!session || session.revokedAt || session.expiresAt < new Date()) {
      // A revoked or unknown token being presented again is the "this refresh
      // token may have been stolen" signal called out in auth-and-authorization;
      // we can't always attribute it to a user (hash miss = no row at all), but
      // we record what we can rather than staying silent.
      await this.audit.log({
        actorId: session?.userId,
        action: "auth.refresh",
        entityType: "Session",
        entityId: session?.id,
        outcome: "FAILURE",
        requestId: meta.requestId,
        safeMetadata: {
          reason: !session ? "unknown_token" : session.revokedAt ? "revoked_token_reused" : "expired",
        },
      });
      throw new UnauthorizedException("Invalid or expired session");
    }

    if (session.user.status !== "ACTIVE") {
      throw new ForbiddenException("This account has been suspended");
    }

    // Rotate on every use: the old refresh token can never be replayed again,
    // which is what makes reuse-after-revocation a reliable theft signal.
    await this.prisma.session.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });

    const accessToken = this.signAccessToken(session.user);
    const newRefreshToken = await this.issueRefreshToken(session.userId, meta);

    await this.audit.log({
      actorId: session.userId,
      action: "auth.refresh",
      entityType: "Session",
      entityId: session.id,
      outcome: "SUCCESS",
      requestId: meta.requestId,
    });

    return {
      token: accessToken,
      accessToken,
      refreshToken: newRefreshToken,
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    };
  }

  async logout(refreshToken: string | undefined, requestId?: string) {
    // Deliberately doesn't require a still-valid access token: a user whose
    // 15-minute access token already lapsed (laptop asleep, etc.) must still
    // be able to kill their refresh token, or "logout" silently does nothing.
    // The refresh token itself is what identifies the session to revoke.
    if (!refreshToken) {
      await this.audit.log({ action: "auth.logout", entityType: "Session", outcome: "SUCCESS", requestId });
      return;
    }

    const hash = this.hashRefreshToken(refreshToken);
    const session = await this.prisma.session.findFirst({ where: { refreshTokenHash: hash } });

    if (session && !session.revokedAt) {
      await this.prisma.session.update({ where: { id: session.id }, data: { revokedAt: new Date() } });
    }

    await this.audit.log({
      actorId: session?.userId,
      action: "auth.logout",
      entityType: "Session",
      entityId: session?.id,
      outcome: "SUCCESS",
      requestId,
    });
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        phone: true,
        role: true,
        status: true,
        mustChangePassword: true,
        createdAt: true,
        owner: { select: { id: true, fullName: true } },
        worker: { select: { id: true, fullName: true } },
        security: { select: { id: true, fullName: true } },
      },
    });

    if (!user) throw new UnauthorizedException("User not found");

    // `sub` is kept alongside `id` for compatibility with any existing code
    // that read the old /auth/me shape (which was just the raw JWT payload).
    return { sub: user.id, ...user };
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string, requestId?: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException("User not found");

    const matches = await bcrypt.compare(currentPassword, user.password);
    if (!matches) {
      await this.audit.log({
        actorId: userId,
        action: "auth.change_password",
        entityType: "User",
        entityId: userId,
        outcome: "FAILURE",
        requestId,
        safeMetadata: { reason: "wrong_current_password" },
      });
      throw new UnauthorizedException("Current password is incorrect");
    }

    const hashed = await bcrypt.hash(newPassword, 10);
    await this.prisma.user.update({
      where: { id: userId },
      data: { password: hashed, mustChangePassword: false },
    });

    // A password change is a reasonable trigger to assume "maybe my old
    // password leaked" — so every other active session dies too, not just
    // this one. Costs nothing and closes a real hole.
    await this.prisma.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await this.audit.log({
      actorId: userId,
      action: "auth.change_password",
      entityType: "User",
      entityId: userId,
      outcome: "SUCCESS",
      requestId,
    });
  }

  async updateUserStatus(targetUserId: string, status: UserStatusDto, actorId: string, requestId?: string) {
    const user = await this.prisma.user.update({
      where: { id: targetUserId },
      data: { status },
    });

    if (status === "SUSPENDED") {
      await this.prisma.session.updateMany({
        where: { userId: targetUserId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    await this.audit.log({
      actorId,
      action: "auth.update_user_status",
      entityType: "User",
      entityId: targetUserId,
      outcome: "SUCCESS",
      requestId,
      safeMetadata: { status },
    });

    return { id: user.id, email: user.email, status: user.status };
  }
}
