import { Type } from 'class-transformer';
import { IsArray, IsIn, IsLatitude, IsLongitude, IsNotEmpty, IsNumber, IsOptional, IsString, MaxLength, ValidateNested } from 'class-validator';

export class TaskNoteDto {
  @IsString() @IsNotEmpty() @MaxLength(2000) note!: string;
}

export class TaskLocationDto {
  @IsLatitude() lat!: number;
  @IsLongitude() lng!: number;
  @IsOptional() @IsNumber() accuracyM?: number;
}

export class OfflineOperationDto {
  @IsString() @IsNotEmpty() operationId!: string;
  @IsIn(['TASK_START', 'TASK_END', 'TASK_NOTE', 'TASK_LOCATION']) action!: string;
  @IsString() @IsNotEmpty() taskId!: string;
  @IsOptional() @IsLatitude() lat?: number;
  @IsOptional() @IsLongitude() lng?: number;
  @IsOptional() @IsNumber() accuracyM?: number;
  @IsOptional() @IsString() @MaxLength(2000) note?: string;
  @IsOptional() checklist?: Record<string, boolean>;
  @IsOptional() @IsString() beforePhotoUrl?: string;
  @IsOptional() @IsString() afterPhotoUrl?: string;
}

export class OfflineSyncDto {
  @IsArray() @ValidateNested({ each: true }) @Type(() => OfflineOperationDto)
  operations!: OfflineOperationDto[];
}
