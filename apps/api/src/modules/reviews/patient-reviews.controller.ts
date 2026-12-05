import { AuthPermission } from '../authentication/decorators/auth-permission.decorator';
import { PermissionEnum } from '../authentication/constants/permissions.constant';
import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { HttpResponseBodySuccessDto as ApiResponseDto } from '../../common/dto/http-response-body-success.dto';
import { AuthRole } from '../authentication/decorators/auth-role.decorator';
import { CurrentUser } from '../authentication/decorators/current-user.decorator';
import { RoleEnum } from '../users/constants/roles.constant';
import type { CurrentUserDto } from '../users/dto/responses/current-user.dto';
import { CreateReviewDto } from './dto/patient/create-review.dto';
import { UpdateReviewDto } from './dto/patient/update-review.dto';
import { ReviewsService } from './reviews.service';

@ApiTags('Patient reviews')
@Controller('me')
@AuthRole(RoleEnum.PATIENT)
export class PatientReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Get('reviews/eligible-visits')
  @AuthPermission(PermissionEnum.REVIEWS_CREATE_ME)
  async list(@CurrentUser() user: CurrentUserDto) {
    return new ApiResponseDto(await this.reviewsService.listEligible(user));
  }

  @Get('consultations/:id/review')
  @AuthPermission(PermissionEnum.REVIEWS_CREATE_ME)
  async get(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() user: CurrentUserDto,
  ) {
    return new ApiResponseDto(await this.reviewsService.getMine(id, user));
  }

  @Post('consultations/:id/review')
  @AuthPermission(PermissionEnum.REVIEWS_CREATE_ME)
  async create(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() input: CreateReviewDto,
    @CurrentUser() user: CurrentUserDto,
  ) {
    return new ApiResponseDto(
      await this.reviewsService.create(id, input, user),
    );
  }

  @Patch('consultations/:id/review')
  @AuthPermission(PermissionEnum.REVIEWS_CREATE_ME)
  async update(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() input: UpdateReviewDto,
    @CurrentUser() user: CurrentUserDto,
  ) {
    return new ApiResponseDto(
      await this.reviewsService.update(id, input, user),
    );
  }
}
