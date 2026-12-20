import { IsLatitude, IsLongitude, IsOptional } from "class-validator";

export class GeoPointDto {
  @IsOptional()
  @IsLatitude()
  lat?: number;

  @IsOptional()
  @IsLongitude()
  lng?: number;
}
