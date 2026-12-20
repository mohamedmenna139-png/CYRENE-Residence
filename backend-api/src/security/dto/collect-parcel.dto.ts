import { IsString, MaxLength } from "class-validator";

export class CollectParcelDto {
  @IsString()
  @MaxLength(200)
  collectedByName!: string;
}
