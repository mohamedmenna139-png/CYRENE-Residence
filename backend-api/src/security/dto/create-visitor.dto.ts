import { IsOptional, IsString } from "class-validator";

// Manual (non-QR) gate entry: a delivery, a vendor, a walk-in guest whose
// host didn't send an invite. Everything optional except a name — security
// should still be able to log "someone came in" even with incomplete info
// rather than the entry not being logged at all.
export class CreateVisitorDto {
  @IsString()
  name!: string;

  @IsOptional()
  @IsString()
  reason?: string;

  @IsOptional()
  @IsString()
  plateNumber?: string;

  @IsOptional()
  @IsString()
  unitId?: string;
}
