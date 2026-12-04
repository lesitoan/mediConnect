import { IsDateString, IsOptional, IsUUID } from 'class-validator';
import { PaginationDto } from '../../../../common/dto/pagination.dto';

export class AvailabilityQueryDto extends PaginationDto {
  // Preserve the response size for clients that do not send pagination.
  override limit = 50;

  @IsDateString()
  date: string;

  @IsOptional()
  @IsUUID()
  specialtyId?: string;

  @IsOptional()
  @IsUUID()
  doctorId?: string;
}
