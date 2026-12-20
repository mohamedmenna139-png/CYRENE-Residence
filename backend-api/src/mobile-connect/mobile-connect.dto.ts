import { IsIn, IsOptional, IsString, Length, MaxLength } from "class-validator";

export const TASK_ISSUE_TYPES = ["PROBLEM", "DELAY", "BLOCKED"] as const;
export type TaskIssueType = (typeof TASK_ISSUE_TYPES)[number];

/** A worker's report of an unexpected problem, a delay or a blocker on an assigned task. */
export class TaskIssueDto {
  @IsIn(TASK_ISSUE_TYPES) type!: TaskIssueType;
  @IsString() @Length(3, 1000) note!: string;
  /** Optional photo evidence already uploaded through POST /media/upload by the same worker. */
  @IsOptional() @IsString() @MaxLength(120) photoUrl?: string;
}

export class TaskAcceptDto {
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class UnitLookupQuery {
  @IsString() @Length(1, 40) number!: string;
}
