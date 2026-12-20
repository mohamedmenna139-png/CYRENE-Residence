import { IsDateString, IsOptional, IsString } from "class-validator";

export class TransferUnitDto {
  @IsString()
  newOwnerId!: string;

  @IsOptional()
  @IsDateString()
  purchasedAt?: string;

  @IsOptional()
  @IsDateString()
  deliveredAt?: string;
}
