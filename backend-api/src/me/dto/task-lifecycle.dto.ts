import { IsInt, IsLatitude, IsLongitude, IsOptional, IsString, Max, Min } from "class-validator";

export class StartTaskDto {
  @IsOptional()
  @IsLatitude()
  lat?: number;

  @IsOptional()
  @IsLongitude()
  lng?: number;
}

export class EndTaskDto {
  @IsOptional()
  checklist?: Record<string, boolean>;

  @IsOptional()
  @IsString()
  beforePhotoUrl?: string;

  @IsOptional()
  @IsString()
  afterPhotoUrl?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class ConfirmTaskDto {
  // Enforced here because the schema can't (Task.ownerRating is a bare
  // Int?) — this is exactly the "application-enforced invariant not in the
  // schema" gap the V3.0 audit flagged for this field.
  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;
}
