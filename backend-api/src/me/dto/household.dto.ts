import { ArrayUnique, IsArray, IsEmail, IsEnum, IsOptional, IsString } from "class-validator";

// A fixed, known set rather than free-text — an owner grants exactly these
// capabilities to a family member, nothing open-ended. Extending this list
// is a code change, which is the right amount of friction for something
// that controls who can act on an owner's behalf.
export enum HouseholdPermissionKey {
  SERVICE_REQUESTS_CREATE = "service_requests.create",
  COMPLAINTS_CREATE = "complaints.create",
  APPOINTMENTS_CREATE = "appointments.create",
  QR_INVITES_CREATE = "qr_invites.create",
}

export class InviteHouseholdMemberDto {
  @IsString()
  fullName!: string;

  @IsString()
  relationship!: string;

  @IsEmail()
  email!: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsArray()
  @ArrayUnique()
  @IsEnum(HouseholdPermissionKey, { each: true })
  permissions!: HouseholdPermissionKey[];
}

export class UpdateHouseholdPermissionsDto {
  @IsArray()
  @ArrayUnique()
  @IsEnum(HouseholdPermissionKey, { each: true })
  permissions!: HouseholdPermissionKey[];
}
