import { IsOptional, IsString, MaxLength } from "class-validator";

export class ResolveIncidentDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  resolutionNotes?: string;
}
