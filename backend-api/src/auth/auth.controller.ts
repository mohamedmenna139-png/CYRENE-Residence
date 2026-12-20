import { Body, Controller, Get, Param, Patch, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { AuthService } from "./auth.service";
import { LoginDto } from "./dto/login.dto";
import { RefreshTokenDto } from "./dto/refresh-token.dto";
import { ChangePasswordDto } from "./dto/change-password.dto";
import { UpdateUserStatusDto } from "./dto/update-user-status.dto";
import { Public } from "./decorators/public.decorator";
import { CurrentUser } from "./decorators/current-user.decorator";
import { Roles } from "./decorators/roles.decorator";
import { Role } from "@prisma/client";

const REFRESH_COOKIE = "cyrene_refresh";
const ACCESS_COOKIE = "cyrene_session";
const isProd = process.env.NODE_ENV === "production";

@Controller("auth")
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  private setAuthCookies(res: Response, accessToken: string, refreshToken: string) {
    res.cookie(ACCESS_COOKIE, accessToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: "lax",
      maxAge: 15 * 60 * 1000,
    });
    // Scoped to /auth so the (bigger, longer-lived) refresh token is never
    // attached to ordinary API calls — only to refresh/logout themselves.
    res.cookie(REFRESH_COOKIE, refreshToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: "lax",
      path: "/auth",
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });
  }

  private clearAuthCookies(res: Response) {
    res.clearCookie(ACCESS_COOKIE);
    res.clearCookie(REFRESH_COOKIE, { path: "/auth" });
  }

  @Public()
  @Post("login")
  async login(@Body() dto: LoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const result = await this.authService.login(dto.email, dto.password, {
      userAgent: req.headers["user-agent"],
      ipAddress: req.ip,
      requestId: req.requestId,
    });

    this.setAuthCookies(res, result.accessToken, result.refreshToken);
    return result;
  }

  @Public()
  @Post("refresh")
  async refresh(@Body() dto: RefreshTokenDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const incoming = req.cookies?.[REFRESH_COOKIE] ?? dto.refreshToken;
    const result = await this.authService.refresh(incoming, {
      userAgent: req.headers["user-agent"],
      ipAddress: req.ip,
      requestId: req.requestId,
    });

    this.setAuthCookies(res, result.accessToken, result.refreshToken);
    return result;
  }

  @Public()
  @Post("logout")
  async logout(@Body() dto: RefreshTokenDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const incoming = req.cookies?.[REFRESH_COOKIE] ?? dto.refreshToken;
    await this.authService.logout(incoming, req.requestId);
    this.clearAuthCookies(res);
    return { success: true };
  }

  @Get("me")
  me(@CurrentUser() user: { sub: string }) {
    return this.authService.me(user.sub);
  }

  @Post("change-password")
  async changePassword(@Body() dto: ChangePasswordDto, @CurrentUser() user: { sub: string }, @Req() req: Request) {
    await this.authService.changePassword(user.sub, dto.currentPassword, dto.newPassword, req.requestId);
    return { success: true };
  }

  @Roles(Role.ADMIN)
  @Patch("users/:id/status")
  async updateUserStatus(
    @Param("id") id: string,
    @Body() dto: UpdateUserStatusDto,
    @CurrentUser() user: { sub: string },
    @Req() req: Request
  ) {
    return this.authService.updateUserStatus(id, dto.status, user.sub, req.requestId);
  }
}
