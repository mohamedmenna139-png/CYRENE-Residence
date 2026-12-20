import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { JwtService } from "@nestjs/jwt";
import { PrismaService } from "../../prisma/prisma.service";
import { IS_PUBLIC_KEY } from "../decorators/public.decorator";

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest();
    const token = request.cookies?.cyrene_session ?? this.extractBearer(request);

    if (!token) {
      throw new UnauthorizedException("No session token");
    }

    let claims: {sub?: string; role?: string};
    try { claims = this.jwtService.verify(token); }
    catch { throw new UnauthorizedException("Invalid or expired session"); }
    if (!claims.sub) throw new UnauthorizedException("Invalid session identity");
    const user = await this.prisma.user.findUnique({where:{id:claims.sub},select:{status:true,role:true,mustChangePassword:true}});
    if (!user || user.status !== "ACTIVE" || user.role !== claims.role) throw new UnauthorizedException("Account is inactive or role changed");
    const handler = context.getHandler().name;
    const isAuthSetup = context.getClass().name === "AuthController" && ["me","changePassword"].includes(handler);
    if (user.mustChangePassword && !isAuthSetup) throw new ForbiddenException("Change your temporary password first");
    request.user = claims;
    return true;
  }

  private extractBearer(request: any): string | null {
    const header = request.headers?.authorization;
    if (!header?.startsWith("Bearer ")) return null;
    return header.slice(7);
  }
}
