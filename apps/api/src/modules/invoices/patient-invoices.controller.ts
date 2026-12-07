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
import { PaginationDto } from '../../common/dto/pagination.dto';
import { Auth } from '../authentication/decorators/auth.decorator';
import { CurrentUser } from '../authentication/decorators/current-user.decorator';
import { PermissionEnum } from '../authentication/constants/permissions.constant';
import { RoleEnum } from '../users/constants/roles.constant';
import { CurrentUserDto } from '../users/dto/responses/current-user.dto';
import { InvoiceQueriesService } from './invoice-queries.service';

@ApiTags('Patient invoices')
@Controller('me/invoices')
export class PatientInvoicesController {
  constructor(private readonly invoices: InvoiceQueriesService) {}

  @Get()
  @Auth({
    roles: [RoleEnum.PATIENT],
    permissions: [PermissionEnum.INVOICES_READ_ME],
  })
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Danh sách hóa đơn của bệnh nhân đang đăng nhập' })
  async list(
    @Query() query: PaginationDto,
    @CurrentUser() actor: CurrentUserDto,
  ) {
    const { items, pagination } = await this.invoices.listForPatient(
      query,
      actor.id,
    );
    return new HttpResponseBodySuccessDto(items, pagination);
  }

  @Get(':id')
  @Auth({
    roles: [RoleEnum.PATIENT],
    permissions: [PermissionEnum.INVOICES_READ_ME],
  })
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Chi tiết hóa đơn của bệnh nhân đang đăng nhập' })
  async get(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() actor: CurrentUserDto,
  ) {
    return new HttpResponseBodySuccessDto(
      await this.invoices.getForPatient(id, actor.id),
    );
  }
}
