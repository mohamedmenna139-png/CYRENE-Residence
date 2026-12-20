import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Role } from "@prisma/client";
import { ROLES_KEY } from "../decorators/roles.decorator";
import { IS_PUBLIC_KEY } from "../decorators/public.decorator";

/**
 * Runs after JwtAuthGuard (which populates request.user from the access
 * token). Fails closed: no @Roles() metadata on the handler means "any
 * authenticated role may call this" (an explicit, visible choice — see the
 * decorator) but a @Roles() list that doesn't include the caller's role is
 * always rejected. This guard only checks the coarse role; ownership of the
 * specific record (e.g. "is this owner's own complaint") is each service's
 * job and is never skipped just because the role matched.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const required = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!required || required.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const role = request.user?.role as Role | undefined;

    if (!role || !required.includes(role)) {
      throw new ForbiddenException("You don't have permission to perform this action");
    }

    return true;
  }
}
