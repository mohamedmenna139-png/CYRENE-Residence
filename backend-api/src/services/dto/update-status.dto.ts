import { IsEnum } from "class-validator";

export enum RequestStatusDto {
  PENDING = "PENDING",
  ASSIGNED = "ASSIGNED",
  IN_PROGRESS = "IN_PROGRESS",
  COMPLETED = "COMPLETED",
  CANCELLED = "CANCELLED",
}

export class UpdateStatusDto {
  @IsEnum(RequestStatusDto)
  status!: RequestStatusDto;
}
