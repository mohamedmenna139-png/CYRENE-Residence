import { IsString, MaxLength } from "class-validator";

export class CreateMyComplaintDto {
  @IsString()
  @MaxLength(200)
  subject!: string;

  @IsString()
  @MaxLength(4000)
  description!: string;
}
