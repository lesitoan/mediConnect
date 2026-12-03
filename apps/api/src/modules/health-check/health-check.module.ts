import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { HealthCheckController } from './health-check.controller';
import { HealthCheckService } from './services/health-check.service';
import { RedisModule } from '../redis/redis.module';

@Module({
  imports: [DatabaseModule, RedisModule],
  controllers: [HealthCheckController],
  providers: [HealthCheckService],
})
export class HealthCheckModule {}
