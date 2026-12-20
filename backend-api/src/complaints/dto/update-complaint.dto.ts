import { IsEnum, IsOptional, IsString } from "class-validator";

export enum ComplaintStatusDto {
  OPEN = "OPEN",
  IN_PROGRESS = "IN_PROGRESS",
  RESOLVED = "RESOLVED",
}

export class UpdateComplaintDto {
  @IsEnum(ComplaintStatusDto)
  status!: ComplaintStatusDto;

  @IsOptional()
  @IsString()
  response?: string;
}
