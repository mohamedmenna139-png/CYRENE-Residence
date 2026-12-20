import { IsEnum } from "class-validator";

export enum UserStatusDto {
  ACTIVE = "ACTIVE",
  SUSPENDED = "SUSPENDED",
}

export class UpdateUserStatusDto {
  @IsEnum(UserStatusDto)
  status!: UserStatusDto;
}
