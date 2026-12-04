import {
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { HttpResponseBodySuccessDto } from '../../common/dto/http-response-body-success.dto';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { Auth } from '../authentication/decorators/auth.decorator';
import { CurrentUser } from '../authentication/decorators/current-user.decorator';
import { PermissionEnum } from '../authentication/constants/permissions.constant';
import { CurrentUserDto } from '../users/dto/responses/current-user.dto';
import { NotificationsService } from './notifications.service';

@Controller('me/notifications')
export class MeNotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @Auth({ permissions: [PermissionEnum.NOTIFICATIONS_READ_ME] })
  async list(
    @CurrentUser() user: CurrentUserDto,
    @Query() query: PaginationDto,
  ) {
    const result = await this.notifications.list(user.id, query);
    return new HttpResponseBodySuccessDto(result.data, result.pagination);
  }

  @Post('read-all')
  @Auth({ permissions: [PermissionEnum.NOTIFICATIONS_MARK_READ_ME] })
  @Header('Cache-Control', 'no-store')
  async markAllRead(@CurrentUser() user: CurrentUserDto) {
    return new HttpResponseBodySuccessDto(
      await this.notifications.markAllRead(user.id),
    );
  }

  @Post(':id/read')
  @Auth({ permissions: [PermissionEnum.NOTIFICATIONS_MARK_READ_ME] })
  @Header('Cache-Control', 'no-store')
  async markRead(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() user: CurrentUserDto,
  ) {
    return new HttpResponseBodySuccessDto(
      await this.notifications.markRead(id, user.id),
    );
  }
}
