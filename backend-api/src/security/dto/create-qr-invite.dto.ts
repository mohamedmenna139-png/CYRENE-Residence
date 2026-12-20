import { IsInt, IsISO8601, IsOptional, IsString, Min } from "class-validator";

export class CreateQrInviteDto {
  @IsString()
  ownerId!: string;

  @IsString()
  guestName!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  maxGuests?: number;

  @IsISO8601()
  validFrom!: string;

  @IsISO8601()
  validTo!: string;
}
