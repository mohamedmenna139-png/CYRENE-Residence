import { IsISO8601, IsOptional, IsString } from "class-validator";

export class CreateMyAppointmentDto {
  @IsISO8601()
  requestedAt!: string;

  @IsOptional()
  @IsString()
  notes?: string;
}
