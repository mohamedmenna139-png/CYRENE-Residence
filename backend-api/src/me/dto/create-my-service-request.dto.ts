import { IsISO8601, IsString } from "class-validator";

export class CreateMyServiceRequestDto {
  @IsString()
  serviceTypeId!: string;

  @IsISO8601()
  scheduledAt!: string;

  // ownerId/workerId/unitId are deliberately absent: the owner is derived
  // from the session (never trusted from the body), and no worker/unit is
  // assigned yet — that's a dispatch action admin-web still performs via
  // the existing POST /services.
}
