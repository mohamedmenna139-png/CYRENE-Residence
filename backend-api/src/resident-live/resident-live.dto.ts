import { IsBoolean, IsIn, IsISO8601, IsNotEmpty, IsOptional, IsString, MaxLength } from "class-validator";

export const CONTENT_KINDS = ["EVENT", "HOTEL", "KIDS", "MARKET", "NEIGHBOR_SERVICE", "REWARD", "DIRECTORY", "SEA", "DISCOVER", "TRANSPORTATION"] as const;
// Support requests raised from the resident app. Inquiry kinds mirror the published content kinds so a
// resident can ask about a specific listing; device-support kinds are requests only and never control hardware.
export const CASE_KINDS = ["AWAY_WATCH", "WATCH_REVIEW", "DELIVERY", "HOME_SAFETY", "RENTAL", "VALUATION", "UTILITIES", "VIOLATION", "MEDICAL_ASSISTANCE",
  "DIGITAL_KEY_SUPPORT", "SMART_HOME_SUPPORT", ...CONTENT_KINDS] as const;

export class ContentDto {
  @IsIn(CONTENT_KINDS) kind!: string;
  @IsString() @IsNotEmpty() @MaxLength(120) title!: string;
  @IsString() @IsNotEmpty() @MaxLength(2000) description!: string;
  @IsBoolean() published!: boolean;
  @IsOptional() @IsISO8601() startsAt?: string;
  @IsOptional() @IsISO8601() endsAt?: string;
}
export class PublishDto {
  @IsBoolean() published!: boolean;
}
export class CreateCaseDto {
  @IsIn(CASE_KINDS) kind!: string;
  @IsString() @IsNotEmpty() unitId!: string;
  @IsString() @IsNotEmpty() @MaxLength(2000) details!: string;
  @IsOptional() @IsISO8601() startsAt?: string;
  @IsOptional() @IsISO8601() endsAt?: string;
}
export class ReviewCaseDto {
  @IsIn(["APPROVED","REJECTED","COMPLETED","CANCELLED"]) status!: string;
  @IsString() @IsNotEmpty() @MaxLength(1000) note!: string;
  @IsOptional() @IsString() assignedSecurityUserId?: string;
}
export class CheckCaseDto {
  @IsString() @IsNotEmpty() @MaxLength(1000) note!: string;
}
