import { ArrayMaxSize, IsArray, IsEmail, IsIn, IsInt, IsISO8601, IsOptional, IsString, Length, Max, MaxLength, Min } from 'class-validator';
export class ActivateOwnerDto {
 @IsString() @Length(2,150) fullName!:string;
 @IsString() @Length(3,40) nationalId!:string;
 @IsString() @Length(8,30) phone!:string;
 @IsEmail() @MaxLength(254) email!:string;
 @IsString() @Length(8,72) activationCode!:string;
 @IsString() @Length(8,72) password!:string;
}
export class MobileRequestDto {
 @IsString() @Length(1,100) serviceTypeId!:string;
 @IsString() @Length(1,100) unitId!:string;
 @IsISO8601() scheduledAt!:string;
 @IsString() @Length(3,4000) description!:string;
 @IsIn(['LOW','NORMAL','HIGH','URGENT']) priority!:string;
 @IsOptional() @IsArray() @ArrayMaxSize(5) @IsString({each:true}) @Length(1,100,{each:true}) attachmentIds?:string[];
 @IsString() @Length(8,100) requestKey!:string;
}
export class MobileReviewDto {
 @IsInt() @Min(1) @Max(5) rating!:number;
 @IsOptional() @IsString() @MaxLength(2000) comment?:string;
}
export class MobileComplaintDto {
 @IsString() @Length(3,200) subject!:string;
 @IsString() @Length(3,4000) description!:string;
 @IsIn(['SERVICE','SECURITY','FACILITIES','NOISE','BILLING','OTHER']) category!:string;
 @IsIn(['LOW','MEDIUM','HIGH','URGENT']) severity!:string;
 @IsOptional() @IsString() @Length(1,100) unitId?:string;
 @IsOptional() @IsArray() @ArrayMaxSize(5) @IsString({each:true}) @Length(1,100,{each:true}) attachmentIds?:string[];
 @IsString() @Length(8,100) requestKey!:string;
}
export class MobileInviteDto {
 @IsString() @Length(2,150) guestName!:string;
 @IsString() @MaxLength(100) unitId!:string;
 @IsOptional() @IsString() @MaxLength(30) guestPhone?:string;
 @IsOptional() @IsString() @MaxLength(100) plateNumber?:string;
 @IsOptional() @IsString() @MaxLength(200) purpose?:string;
 @IsInt() @Min(1) @Max(20) maxGuests!:number;
 @IsISO8601() validFrom!:string;
 @IsISO8601() validTo!:string;
 @IsString() @Length(8,100) requestKey!:string;
}
