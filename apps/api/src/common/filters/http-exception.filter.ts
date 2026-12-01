import {
  ArgumentsHost,
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  type ExceptionFilter,
} from '@nestjs/common';
import type { Response } from 'express';
import { Prisma } from '../../generated/prisma/client';
import { HttpResponseBodyFailDto } from '../dto/http-response-body-fail.dto';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Internal server error';
    let code: string | undefined;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else if (
        typeof body === 'object' &&
        body !== null &&
        'message' in body
      ) {
        const detail: unknown = body.message;
        if (typeof detail === 'string') message = detail;
        else if (
          Array.isArray(detail) &&
          detail.every((item) => typeof item === 'string')
        ) {
          message = detail;
        }
        if ('code' in body && typeof body.code === 'string') code = body.code;
      }
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2002') {
        status = HttpStatus.CONFLICT;
        message = 'Resource already exists';
      } else if (exception.code === 'P2025') {
        status = HttpStatus.NOT_FOUND;
        message = 'Resource not found';
      } else if (exception.code === 'P2034') {
        status = HttpStatus.CONFLICT;
        message = 'Resource was updated concurrently. Please retry.';
      } else if (exception.code === 'P1017') {
        status = HttpStatus.SERVICE_UNAVAILABLE;
        message = 'Database is unavailable';
      }
    }
    if (status === HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(
        'Unhandled request failure',
        exception instanceof Error ? exception.stack : undefined,
      );
    }
    response
      .status(status)
      .json(new HttpResponseBodyFailDto(status, message, code));
  }
}
