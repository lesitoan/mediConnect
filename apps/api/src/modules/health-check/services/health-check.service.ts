import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../../database/services/prisma.service';
import { HttpResponseBodySuccessDto } from '../../../common/dto/http-response-body-success.dto';
import { RedisService } from '../../redis/services/redis.service';

@Injectable()
export class HealthCheckService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async check() {
    try {
      await Promise.all([
        this.prisma.$queryRaw`SELECT 1`,
        this.redis.get('health-check'),
      ]);
      return new HttpResponseBodySuccessDto({
        status: 'OK',
        database: 'OK',
        redis: 'OK',
      });
    } catch {
      throw new ServiceUnavailableException('Database or Redis is unavailable');
    }
  }
}
