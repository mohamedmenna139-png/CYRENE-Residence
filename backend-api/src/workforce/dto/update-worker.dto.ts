import { ArrayUnique, IsArray, IsEnum, IsOptional, IsString } from "class-validator";

export enum WorkerStatusDto {
  ACTIVE = "ACTIVE",
  ON_LEAVE = "ON_LEAVE",
  SUSPENDED = "SUSPENDED",
}

export class UpdateWorkerDto {
  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  specialty?: string;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  skills?: string[];

  @IsOptional()
  @IsEnum(WorkerStatusDto)
  status?: WorkerStatusDto;
}
