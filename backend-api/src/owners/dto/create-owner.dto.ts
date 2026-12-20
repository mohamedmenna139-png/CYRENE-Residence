import { IsEmail, IsEnum, IsOptional, IsString, ValidateIf } from "class-validator";

export enum UnitTypeDto {
  APARTMENT = "APARTMENT",
  STUDIO = "STUDIO",
  UNIT = "UNIT",
  VILLA = "VILLA",
}

export class CreateOwnerDto {
  @IsString()
  fullName!: string;

  @IsEmail()
  email!: string;

  @IsOptional()
  @IsString()
  phone?: string;

  // Both unit fields are optional together: an owner can be created with no
  // unit yet (e.g. onboarding someone ahead of a resale closing), then
  // attached to a unit later via POST /owners/units/:unitId/transfer. But if
  // either is given, the other becomes required — a unit needs both a type
  // and a number, never just one.
  @ValidateIf((dto) => dto.unitNumber !== undefined)
  @IsEnum(UnitTypeDto)
  unitType?: UnitTypeDto;

  @ValidateIf((dto) => dto.unitType !== undefined)
  @IsString()
  unitNumber?: string;

  @IsOptional()
  @IsString()
  block?: string;

  @IsOptional()
  @IsString()
  building?: string;
}
