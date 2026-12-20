import { ArrayUnique, IsArray, IsEmail, IsOptional, IsString } from "class-validator";

export class CreateWorkerDto {
  @IsString()
  fullName!: string;

  @IsEmail()
  email!: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsString()
  specialty!: string;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  skills?: string[];
}
