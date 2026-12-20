import { IsEnum } from "class-validator";

export enum AppointmentStatusDto {
  PENDING = "PENDING",
  CONFIRMED = "CONFIRMED",
  REJECTED = "REJECTED",
  DONE = "DONE",
}

export class UpdateAppointmentDto {
  @IsEnum(AppointmentStatusDto)
  status!: AppointmentStatusDto;
}
