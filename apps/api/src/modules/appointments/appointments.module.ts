import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { PatientAppointmentsController } from './patient-appointments.controller';
import { AppointmentsRepository } from './appointments.repository';
import { AppointmentsService } from './appointments.service';
import { SchedulesModule } from '../schedules/schedules.module';
import { InvoicesModule } from '../invoices/invoices.module';
import { AuditLogsModule } from '../audit-logs/audit-logs.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    DatabaseModule,
    SchedulesModule,
    InvoicesModule,
    AuditLogsModule,
    NotificationsModule,
  ],
  controllers: [PatientAppointmentsController],
  providers: [AppointmentsRepository, AppointmentsService],
  exports: [AppointmentsService],
})
export class AppointmentsModule {}
