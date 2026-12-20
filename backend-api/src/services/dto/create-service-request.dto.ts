import { IsISO8601, IsOptional, IsString } from "class-validator";

export class CreateServiceRequestDto {
  @IsString()
  ownerId!: string;

  @IsString()
  serviceTypeId!: string;

  @IsISO8601()
  scheduledAt!: string;

  @IsOptional()
  @IsString()
  unitId?: string;

  @IsOptional()
  @IsString()
  workerId?: string;
}
