import { IsEnum, IsOptional, IsString, MaxLength } from "class-validator";

// Mirrors Prisma's IncidentSeverity enum rather than importing it directly
// (same approach as WorkerStatusDto in workforce/dto/update-worker.dto.ts):
// keeps the class-validator @IsEnum() check self-contained in this file
// instead of depending on exactly what shape the generated Prisma client
// exports, which this sandbox can't verify end-to-end (see the backend's
// "verification strategy" note delivered with V3.0).
export enum IncidentSeverityDto {
  LOW = "LOW",
  MEDIUM = "MEDIUM",
  HIGH = "HIGH",
}

export class CreateIncidentDto {
  @IsString()
  @MaxLength(2000)
  description!: string;

  @IsOptional()
  @IsString()
  photoUrl?: string;

  @IsOptional()
  @IsEnum(IncidentSeverityDto)
  severity?: IncidentSeverityDto;
}
