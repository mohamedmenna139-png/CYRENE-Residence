import { SetMetadata } from "@nestjs/common";
import { Role } from "@prisma/client";

export const ROLES_KEY = "roles";

/**
 * Restricts a route to the given roles. Stacks with the global JwtAuthGuard
 * (which only proves "a valid session exists") — RolesGuard reads this
 * metadata and checks request.user.role against it. A route with no @Roles()
 * at all is reachable by any authenticated role; that's a deliberate choice
 * per-route, not an oversight, so every controller method should carry one
 * unless it's genuinely meant to be shared (e.g. reading announcements).
 */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
