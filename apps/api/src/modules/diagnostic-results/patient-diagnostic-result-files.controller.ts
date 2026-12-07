import {
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Query,
  StreamableFile,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PermissionEnum } from '../authentication/constants/permissions.constant';
import { Auth } from '../authentication/decorators/auth.decorator';
import { CurrentUser } from '../authentication/decorators/current-user.decorator';
import { RoleEnum } from '../users/constants/roles.constant';
import type { CurrentUserDto } from '../users/dto/responses/current-user.dto';
import { DiagnosticResultsService } from './diagnostic-results.service';

@ApiTags('My diagnostic result files')
@Controller('me/consultations')
@Auth({
  roles: [RoleEnum.PATIENT],
  permissions: [PermissionEnum.MEDICAL_RECORDS_READ_ME],
})
export class PatientDiagnosticResultFilesController {
  constructor(private readonly diagnosticResults: DiagnosticResultsService) {}

  @Get(':consultationId/lab-files/:fileId')
  @Header('Cache-Control', 'private, no-store')
  async readFile(
    @Param('consultationId', new ParseUUIDPipe({ version: '4' }))
    consultationId: string,
    @Param('fileId', new ParseUUIDPipe({ version: '4' })) fileId: string,
    @Query('orderRef') orderRef: string,
    @CurrentUser() user: CurrentUserDto,
  ) {
    const file = await this.diagnosticResults.readPatientFile(
      consultationId,
      orderRef,
      fileId,
      user,
    );
    return new StreamableFile(file.buffer, {
      type: file.mimeType,
      disposition: 'inline',
    });
  }
}
