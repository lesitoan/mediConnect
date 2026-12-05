import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OtpDeliveryService } from './services/otp-delivery.service';
import { TextbeeSmsService } from './services/textbee-sms.service';
import { DatabaseModule } from '../database/database.module';
import { NotificationsService } from './notifications.service';
import { MeNotificationsController } from './me-notifications.controller';

@Module({
  imports: [DatabaseModule],
  controllers: [MeNotificationsController],
  providers: [
    NotificationsService,
    OtpDeliveryService,
    {
      provide: TextbeeSmsService,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => new TextbeeSmsService(config),
    },
  ],
  exports: [OtpDeliveryService, TextbeeSmsService, NotificationsService],
})
export class NotificationsModule {}
