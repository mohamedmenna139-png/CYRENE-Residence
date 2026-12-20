import { IsOptional, IsString } from "class-validator";

// Everything here is optional: the invite itself carries guestName, and a
// guard may not always have a plate or an exact unit at hand when scanning.
export class VerifyQrDto {
  @IsOptional()
  @IsString()
  visitorName?: string;

  @IsOptional()
  @IsString()
  plateNumber?: string;

  // Trusted here (unlike anything under /me/*): this endpoint is
  // SECURITY/ADMIN-only, and a guard choosing which unit a guest is headed
  // to is exactly the kind of contextual judgment call this role already
  // makes when creating a QrInvite for an arbitrary ownerId today.
  @IsOptional()
  @IsString()
  unitId?: string;
}
