import { IsOptional, IsString, MaxLength } from "class-validator";

export class CreateMyVehicleDto {
  @IsString()
  @MaxLength(20)
  plateNumber!: string;

  @IsOptional()
  @IsString()
  color?: string;

  @IsOptional()
  @IsString()
  model?: string;
}
