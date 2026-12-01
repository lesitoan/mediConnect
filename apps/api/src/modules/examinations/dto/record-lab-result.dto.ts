import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { AutoTrim } from '../../../common/decorators/auto-trim.decorator';

export class RecordLabResultDto {
  @ApiProperty({ maxLength: 150 })
  @AutoTrim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  orderRef!: string;

  @ApiProperty({ maxLength: 10000 })
  @AutoTrim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(10000)
  result!: string;

  @ApiProperty({ maxLength: 255 })
  @AutoTrim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  source!: string;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsDateString()
  returnedAt?: string;

  @ApiProperty({ format: 'date-time' })
  @IsNotEmpty()
  @IsDateString()
  expectedUpdatedAt!: string;
}
