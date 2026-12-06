import {
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { HttpResponseBodySuccessDto } from '../../common/dto/http-response-body-success.dto';
import { AuthPermission } from '../authentication/decorators/auth-permission.decorator';
import { PermissionEnum } from '../authentication/constants/permissions.constant';
import { AuthRole } from '../authentication/decorators/auth-role.decorator';
import { CurrentUser } from '../authentication/decorators/current-user.decorator';
import { RoleEnum } from '../users/constants/roles.constant';
import type { CurrentUserDto } from '../users/dto/responses/current-user.dto';
import { InvoiceQueriesService } from './invoice-queries.service';
import { PatientInvoiceQueryDto } from './dto/patient/patient-invoice-query.dto';

@ApiTags('Patient invoices')
@Controller('me/invoices')
@AuthRole(RoleEnum.PATIENT)
export class PatientInvoicesController {
  constructor(private readonly invoices: InvoiceQueriesService) {}

  @Get()
  @AuthPermission(PermissionEnum.INVOICES_READ_ME)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Danh sách hóa đơn đã thanh toán của bệnh nhân' })
  async list(
    @CurrentUser() user: CurrentUserDto,
    @Query() query: PatientInvoiceQueryDto,
  ) {
    const result = await this.invoices.listMine(user.id, query);
    return new HttpResponseBodySuccessDto(
      { items: result.items, summary: result.summary },
      result.pagination,
    );
  }

  @Get(':id')
  @AuthPermission(PermissionEnum.INVOICES_READ_ME)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Chi tiết hóa đơn của bệnh nhân đang đăng nhập' })
  async get(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() user: CurrentUserDto,
  ) {
    return new HttpResponseBodySuccessDto(
      await this.invoices.getMine(id, user.id),
    );
  }
}
