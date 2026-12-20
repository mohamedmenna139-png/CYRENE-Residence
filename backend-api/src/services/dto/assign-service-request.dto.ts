import { IsNotEmpty, IsString } from "class-validator";

export class AssignServiceRequestDto {
  @IsString()
  @IsNotEmpty()
  workerId!: string;

  @IsString()
  @IsNotEmpty()
  unitId!: string;
}
