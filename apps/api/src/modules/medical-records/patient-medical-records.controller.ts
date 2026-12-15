import {
  Controller,
  Body,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Query,
  Post,
  StreamableFile,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { HttpResponseBodySuccessDto } from '../../common/dto/http-response-body-success.dto';
import { PermissionEnum } from '../authentication/constants/permissions.constant';
import { Auth } from '../authentication/decorators/auth.decorator';
import { CurrentUser } from '../authentication/decorators/current-user.decorator';
import { RoleEnum } from '../users/constants/roles.constant';
import { CurrentUserDto } from '../users/dto/responses/current-user.dto';
import { ConsultationQueryDto } from './dto/patient/consultation-query.dto';
import { MedicalRecordQueryDto } from './dto/patient/medical-record-query.dto';
import { CreatePatientAllergyDto } from './dto/patient/create-patient-allergy.dto';
import { MedicalRecordsService } from './medical-records.service';

@ApiTags('My medical records')
@Controller('me')
@Auth({
  roles: [RoleEnum.PATIENT],
  permissions: [PermissionEnum.MEDICAL_RECORDS_READ_ME],
})
export class PatientMedicalRecordsController {
  constructor(private readonly records: MedicalRecordsService) {}

  @Get('consultations/:id/diagnostic-images/:fileId')
  @Header('Cache-Control', 'private, no-store')
  async readDiagnosticImage(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Param('fileId', new ParseUUIDPipe({ version: '4' })) fileId: string,
    @CurrentUser() user: CurrentUserDto,
  ) {
    const image = await this.records.readDiagnosticImage(id, fileId, user);
    return new StreamableFile(image.buffer, {
      type: image.mimeType,
      disposition: 'inline',
    });
  }

  @Get('medical-records')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Xem tiền sử bệnh và dị ứng của chính mình' })
  async listRecords(
    @Query() query: MedicalRecordQueryDto,
    @CurrentUser() user: CurrentUserDto,
  ) {
    const { items, pagination } = await this.records.listRecords(query, user);
    return new HttpResponseBodySuccessDto(items, pagination);
  }

  @Post('medical-records')
  @Auth({
    roles: [RoleEnum.PATIENT],
    permissions: [PermissionEnum.MEDICAL_RECORDS_WRITE_ME],
  })
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Khai báo dị ứng của chính mình' })
  async createAllergy(
    @Body() input: CreatePatientAllergyDto,
    @CurrentUser() user: CurrentUserDto,
  ) {
    return new HttpResponseBodySuccessDto(
      await this.records.createPatientAllergy(input, user),
    );
  }

  @Get('consultations')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Xem lịch sử khám đã hoàn tất và khóa của chính mình',
  })
  async listConsultations(
    @Query() query: ConsultationQueryDto,
    @CurrentUser() user: CurrentUserDto,
  ) {
    const { items, pagination } = await this.records.listConsultations(
      query,
      user,
    );
    return new HttpResponseBodySuccessDto(items, pagination);
  }

  @Get('consultations/:id')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Xem chi tiết một lần khám đã hoàn tất và khóa' })
  async getConsultation(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() user: CurrentUserDto,
  ) {
    return new HttpResponseBodySuccessDto(
      await this.records.getConsultation(id, user),
    );
  }

  @Get('consultations/:id/files/:fileId')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Xem tệp kết quả cận lâm sàng của lần khám' })
  async getConsultationDiagnosticFile(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Param('fileId', new ParseUUIDPipe({ version: '4' })) fileId: string,
    @CurrentUser() user: CurrentUserDto,
  ) {
    const file = await this.records.readConsultationDiagnosticFile(
      id,
      fileId,
      user,
    );
    return new StreamableFile(file.buffer, {
      type: file.mimeType,
      disposition: 'inline',
    });
  }
}
