import { IsOptional, IsString, MaxLength } from "class-validator";

export class CreateParcelDto {
  @IsString()
  ownerId!: string;

  @IsString()
  @MaxLength(500)
  description!: string;

  @IsOptional()
  @IsString()
  photoUrl?: string;
}
