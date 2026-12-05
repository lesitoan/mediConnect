import { AutoTrim } from '../../../../common/decorators/auto-trim.decorator';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class RejectLeaveRequestDto {
  @AutoTrim()
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  rejectionReason: string;
}
