import { IsOptional, IsString } from "class-validator";

/**
 * Optional on purpose: admin-web sends the refresh token only via the
 * httpOnly cookie (never in the body), while the Flutter apps — which have
 * no cookie jar shared with a browser — send it in the body because they
 * keep it in secure storage. The service checks the cookie first, then
 * falls back to this field.
 */
export class RefreshTokenDto {
  @IsOptional()
  @IsString()
  refreshToken?: string;
}
