import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { getExpiredCheckInCutoff } from '../../common/utils/check-in-grace';
import { getCurrentTime } from '../../common/utils/e2e-clock';
import { clinicDateString } from '../../common/utils/clinic-date';
import {
  AppointmentBookingSource,
  AppointmentStatus,
  CareSessionStatus,
} from '../../generated/prisma/enums';
import type { CurrentUserDto } from '../users/dto/responses/current-user.dto';
import type { BookAppointmentDto } from './dto/patient/book-appointment.dto';
import type { CancelAppointmentDto } from './dto/patient/cancel-appointment.dto';
import type { RescheduleAppointmentDto } from './dto/patient/reschedule-appointment.dto';
import { AppointmentsRepository } from './appointments.repository';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { NotificationsService } from '../notifications/notifications.service';
import type { Prisma } from '../../generated/prisma/client';
import { UserRole } from '../../generated/prisma/enums';

const APPOINTMENT_CHANGE_CUTOFF_HOURS = 2;
const MAX_RESCHEDULE_COUNT = 2;
const MAX_DAILY_APPOINTMENTS_PER_DOCTOR = 2;
const CLINIC_TIME_ZONE = 'Asia/Ho_Chi_Minh';
const CLINIC_DAY_MS = 24 * 60 * 60 * 1000;
const CLINIC_CLOSE_MINUTES = 18 * 60;
const ACTIVE_SLOT_SESSION_STATUSES = [
  CareSessionStatus.SCHEDULED,
  CareSessionStatus.CHECKED_IN,
  CareSessionStatus.WAITING,
  CareSessionStatus.CALLED,
  CareSessionStatus.SKIPPED,
  CareSessionStatus.IN_CONSULTATION,
  CareSessionStatus.WAITING_LAB,
  CareSessionStatus.PAUSED,
] as const;

function getClinicMinutes(date: Date): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: CLINIC_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const hour = parts.find((part) => part.type === 'hour')?.value;
  const minute = parts.find((part) => part.type === 'minute')?.value;
  if (!hour || !minute) throw new Error('Could not determine clinic time.');
  return Number(hour) * 60 + Number(minute);
}

function getClinicDayStart(date: Date): Date {
  return new Date(`${clinicDateString(date)}T00:00:00+07:00`);
}

function getUnfinishedSessionCutoff(now: Date): Date {
  const todayStart = getClinicDayStart(now);
  return new Date(
    todayStart.getTime() +
      (getClinicMinutes(now) >= CLINIC_CLOSE_MINUTES ? CLINIC_DAY_MS : 0),
  );
}

@Injectable()
export class AppointmentsService {
  constructor(
    private readonly repository: AppointmentsRepository,
    private readonly audit: AuditLogsService,
    private readonly notifications: NotificationsService,
  ) {}

  async book(input: BookAppointmentDto, user: CurrentUserDto) {
    const patient = await this.requirePatient(user.id);
    const now = getCurrentTime();

    try {
      const appointmentId = await this.runWithSerializationRetry(() =>
        this.repository.transaction(async (client) => {
          const slot = await this.repository.findSlotForBooking(
            input.appointmentSlotId,
            client,
          );
          if (!slot) throw new NotFoundException('Appointment slot not found');
          this.assertBookableSlot(slot, now);
          await this.assertSlotOutsideLeave(
            client,
            slot.doctorSchedule.doctorId,
            slot.startsAt,
            slot.endsAt,
          );
          await this.assertPatientDailyDoctorLimit(
            client,
            patient.id,
            slot.doctorSchedule.doctorId,
            slot.startsAt,
            now,
          );

          const overlapping = await client.careSession.count({
            where: {
              appointment: {
                patientId: patient.id,
                status: AppointmentStatus.CONFIRMED,
              },
              status: { in: [...ACTIVE_SLOT_SESSION_STATUSES] },
              appointmentSlot: {
                startsAt: { lt: slot.endsAt },
                endsAt: { gt: slot.startsAt },
              },
            },
          });
          if (overlapping > 0)
            throw new ConflictException(
              'Patient already has an overlapping appointment',
            );

          const appointment = await this.repository.createAppointment(
            {
              appointmentCode: this.createAppointmentCode(),
              patientId: patient.id,
              bookingSource: AppointmentBookingSource.PATIENT,
              status: AppointmentStatus.CONFIRMED,
              createdBy: user.id,
              reason: input.reason?.trim() || null,
            },
            client,
          );
          await this.repository.createCareSession(
            {
              appointmentId: appointment.id,
              appointmentSlotId: slot.id,
              specialtyId: slot.doctorSchedule.doctor.specialtyId,
              status: CareSessionStatus.SCHEDULED,
            },
            client,
          );

          await this.recordChange(
            client,
            user,
            'APPOINTMENT_CREATE',
            appointment.id,
          );
          return appointment.id;
        }),
      );
      return this.repository.findPatientAppointment(patient.id, appointmentId);
    } catch (error) {
      if (this.isUniqueConstraintError(error))
        throw new ConflictException('Appointment slot is no longer available');
      throw error;
    }
  }

  async listMine(user: CurrentUserDto) {
    const patient = await this.requirePatient(user.id);
    const now = getCurrentTime();
    await this.closeUnfinishedSessionsAtClinicClose(now, patient.id);
    await this.repository.expireMissedCheckInsForPatient(
      patient.id,
      getExpiredCheckInCutoff(now),
    );
    return this.repository.findPatientAppointments(patient.id);
  }

  async getMine(id: string, user: CurrentUserDto) {
    const patient = await this.requirePatient(user.id);
    const now = getCurrentTime();
    await this.closeUnfinishedSessionsAtClinicClose(now, patient.id);
    await this.repository.expireMissedCheckInsForPatient(
      patient.id,
      getExpiredCheckInCutoff(now),
    );
    const appointment = await this.repository.findPatientAppointment(
      patient.id,
      id,
    );
    if (!appointment) throw new NotFoundException('Appointment not found');
    return appointment;
  }

  async reschedule(
    id: string,
    input: RescheduleAppointmentDto,
    user: CurrentUserDto,
  ) {
    const patient = await this.requirePatient(user.id);
    try {
      return await this.runWithSerializationRetry(() =>
        this.repository.transaction(async (client) => {
          const appointment = await client.appointment.findFirst({
            where: { id, patientId: patient.id },
            include: {
              careSessions: {
                include: {
                  appointmentSlot: {
                    include: {
                      doctorSchedule: {
                        include: {
                          doctor: { select: { userId: true } },
                        },
                      },
                    },
                  },
                },
              },
            },
          });
          if (!appointment)
            throw new NotFoundException('Appointment not found');
          this.assertRescheduleableAppointment(appointment);

          const session = appointment.careSessions[0];
          if (!session)
            throw new ConflictException('Appointment session not found');
          const previousDoctorUserId =
            session.appointmentSlot?.doctorSchedule.doctor.userId;
          const newSlot = await this.repository.findSlotForBooking(
            input.newAppointmentSlotId,
            client,
          );
          if (!newSlot)
            throw new NotFoundException('New appointment slot not found');
          this.assertBookableSlot(newSlot, getCurrentTime());
          await this.assertSlotOutsideLeave(
            client,
            newSlot.doctorSchedule.doctorId,
            newSlot.startsAt,
            newSlot.endsAt,
          );
          await this.assertPatientDailyDoctorLimit(
            client,
            patient.id,
            newSlot.doctorSchedule.doctorId,
            newSlot.startsAt,
            getCurrentTime(),
            session.id,
          );

          const overlapping = await client.careSession.count({
            where: {
              id: { not: session.id },
              appointment: {
                patientId: patient.id,
                status: AppointmentStatus.CONFIRMED,
              },
              status: { in: [...ACTIVE_SLOT_SESSION_STATUSES] },
              appointmentSlot: {
                startsAt: { lt: newSlot.endsAt },
                endsAt: { gt: newSlot.startsAt },
              },
            },
          });
          if (overlapping > 0)
            throw new ConflictException(
              'Patient already has an overlapping appointment',
            );

          await this.repository.updateCareSession(
            session.id,
            {
              appointmentSlotId: newSlot.id,
              specialtyId: newSlot.doctorSchedule.doctor.specialtyId,
            },
            client,
          );
          await this.repository.updateAppointment(
            id,
            { rescheduleCount: { increment: 1 } },
            client,
          );
          await this.recordChange(
            client,
            user,
            'APPOINTMENT_RESCHEDULE',
            id,
            previousDoctorUserId ? [previousDoctorUserId] : [],
          );
        }),
      );
      return this.repository.findPatientAppointment(patient.id, id);
    } catch (error) {
      if (this.isUniqueConstraintError(error))
        throw new ConflictException(
          'New appointment slot is no longer available',
        );
      throw error;
    }
  }

  async cancel(id: string, input: CancelAppointmentDto, user: CurrentUserDto) {
    const patient = await this.requirePatient(user.id);
    await this.repository.transaction(async (client) => {
      const appointment = await client.appointment.findFirst({
        where: { id, patientId: patient.id },
        include: { careSessions: { include: { appointmentSlot: true } } },
      });
      if (!appointment) throw new NotFoundException('Appointment not found');
      this.assertCancellableAppointment(appointment);
      const cancelledAt = getCurrentTime();
      await client.careSession.updateMany({
        where: {
          appointmentId: id,
          status: CareSessionStatus.SCHEDULED,
        },
        data: { status: CareSessionStatus.CANCELLED },
      });
      await this.repository.updateAppointment(
        id,
        {
          status: AppointmentStatus.CANCELLED,
          cancellationReason: input.reason,
          cancelledAt,
          cancelledBy: user.id,
        },
        client,
      );
      await this.recordChange(client, user, 'APPOINTMENT_CANCEL', id);
    });
    return this.repository.findPatientAppointment(patient.id, id);
  }

  @Cron('0 0 18 * * *', { timeZone: CLINIC_TIME_ZONE })
  async closeUnfinishedSessionsAtClinicClose(
    now: Date = getCurrentTime(),
    patientId?: string,
  ): Promise<void> {
    await this.repository.closeUnfinishedSessionsBefore(
      getUnfinishedSessionCutoff(now),
      patientId,
    );
  }

  async assertPatientDailyDoctorLimit(
    client: Prisma.TransactionClient,
    patientId: string,
    doctorId: string,
    startsAt: Date,
    now: Date = getCurrentTime(),
    excludeCareSessionId?: string,
  ): Promise<void> {
    await this.repository.closeUnfinishedSessionsBefore(
      getUnfinishedSessionCutoff(now),
      patientId,
      client,
    );
    await this.repository.expireMissedCheckInsForPatient(
      patientId,
      getExpiredCheckInCutoff(now),
      client,
    );

    const dayStart = getClinicDayStart(startsAt);
    const dailyAppointments = await client.careSession.count({
      where: {
        ...(excludeCareSessionId ? { id: { not: excludeCareSessionId } } : {}),
        appointment: {
          patientId,
          status: { not: AppointmentStatus.CANCELLED },
        },
        status: {
          notIn: [CareSessionStatus.CANCELLED, CareSessionStatus.NO_SHOW],
        },
        appointmentSlot: {
          startsAt: {
            gte: dayStart,
            lt: new Date(dayStart.getTime() + CLINIC_DAY_MS),
          },
          doctorSchedule: { doctorId },
        },
      },
    });
    if (dailyAppointments >= MAX_DAILY_APPOINTMENTS_PER_DOCTOR) {
      throw new ConflictException(
        'Mỗi bệnh nhân chỉ được đặt tối đa 2 ca khám với cùng một bác sĩ trong ngày.',
      );
    }
  }

  private async requirePatient(userId: string) {
    const patient = await this.repository.findPatientByUserId(userId);
    if (!patient) throw new NotFoundException('Patient profile not found');
    return patient;
  }

  private async recordChange(
    tx: Prisma.TransactionClient,
    user: CurrentUserDto,
    actionCode: string,
    appointmentId: string,
    extraRecipientUserIds: string[] = [],
  ) {
    const title = {
      APPOINTMENT_CREATE: 'Đặt lịch thành công',
      APPOINTMENT_RESCHEDULE: 'Lịch khám đã được thay đổi',
      APPOINTMENT_CANCEL: 'Lịch khám đã được hủy',
    }[actionCode]!;
    await this.audit.record(
      {
        actor: {
          type: 'USER',
          id: user.id,
          name: user.name,
          role: user.role as UserRole,
        },
        actionCode,
        module: 'APPOINTMENTS',
        targetType: 'APPOINTMENT',
        targetId: appointmentId,
        result: 'SUCCESS',
      },
      tx,
    );
    await this.notifications.notifyAppointmentChange(
      tx,
      appointmentId,
      actionCode,
      title,
      extraRecipientUserIds,
    );
  }

  private async assertSlotOutsideLeave(
    client: import('../../generated/prisma/client').Prisma.TransactionClient,
    doctorId: string,
    startsAt: Date,
    endsAt: Date,
  ) {
    const conflictingLeave = await client.leaveRequest.count({
      where: {
        doctorId,
        status: { in: ['RESOLVING', 'APPROVED'] },
        startsAt: { lt: endsAt },
        OR: [{ endsAt: null }, { endsAt: { gt: startsAt } }],
      },
    });
    if (conflictingLeave > 0)
      throw new ConflictException(
        'Appointment slot is blocked by a leave request',
      );
  }

  private assertBookableSlot(
    slot: Awaited<ReturnType<AppointmentsRepository['findSlotForBooking']>>,
    now: Date,
  ): asserts slot is NonNullable<
    Awaited<ReturnType<AppointmentsRepository['findSlotForBooking']>>
  > {
    if (!slot) throw new NotFoundException('Appointment slot not found');
    if (
      slot.isBlocked ||
      slot.doctorSchedule.status !== 'PUBLISHED' ||
      !slot.doctorSchedule.doctor.isActive ||
      !slot.doctorSchedule.doctor.specialty.isActive ||
      slot.doctorSchedule.doctor.specialty.type === 'PARACLINICAL' ||
      slot.doctorSchedule.doctor.user.status !== 'ACTIVE' ||
      slot.doctorSchedule.doctor.user.deletedAt !== null ||
      slot.doctorSchedule.doctor.user.role?.name !== 'DOCTOR' ||
      slot.doctorSchedule.doctor.user.role.status !== 'ACTIVE' ||
      slot.doctorSchedule.doctor.user.role.deletedAt !== null
    )
      throw new ConflictException('Appointment slot is not available');
    if (slot.startsAt.getTime() <= now.getTime())
      throw new ConflictException(
        'Khung giờ khám đã qua hoặc đang diễn ra, vui lòng chọn khung giờ trống tiếp theo.',
      );
    if (slot.careSessions.length > 0)
      throw new ConflictException('Appointment slot is no longer available');
  }

  private assertRescheduleableAppointment(appointment: {
    status: AppointmentStatus;
    rescheduleCount: number;
    careSessions: Array<{
      status: CareSessionStatus;
      appointmentSlot?: { startsAt: Date } | null;
    }>;
  }) {
    if (appointment.rescheduleCount >= MAX_RESCHEDULE_COUNT)
      throw new ConflictException(
        'Appointment has reached the reschedule limit',
      );
    this.assertChangeableAppointment(appointment, 'changed');
  }

  private assertCancellableAppointment(appointment: {
    status: AppointmentStatus;
    careSessions: Array<{
      status: CareSessionStatus;
      appointmentSlot?: { startsAt: Date } | null;
    }>;
  }) {
    this.assertChangeableAppointment(appointment, 'cancelled');
  }

  private assertChangeableAppointment(
    appointment: {
      status: AppointmentStatus;
      careSessions: Array<{
        status: CareSessionStatus;
        appointmentSlot?: { startsAt: Date } | null;
      }>;
    },
    action: 'changed' | 'cancelled',
  ) {
    if (appointment.status !== AppointmentStatus.CONFIRMED)
      throw new ConflictException(`Appointment cannot be ${action}`);
    if (appointment.careSessions.length !== 1)
      throw new ConflictException(
        'Please contact reception to change an appointment with multiple care sessions',
      );
    const session = appointment.careSessions[0];
    if (!session?.appointmentSlot)
      throw new ConflictException('Appointment slot not found');
    if (session.status !== CareSessionStatus.SCHEDULED)
      throw new ConflictException(
        `Appointment cannot be ${action} in its current state`,
      );
    if (
      session.appointmentSlot.startsAt.getTime() - getCurrentTime().getTime() <
      APPOINTMENT_CHANGE_CUTOFF_HOURS * 3600000
    )
      throw new ConflictException(
        `Appointment can only be ${action} at least 2 hours before examination`,
      );
  }

  private createAppointmentCode() {
    return `MDC-${Date.now().toString(36).toUpperCase()}-${Math.random()
      .toString(36)
      .slice(2, 6)
      .toUpperCase()}`;
  }

  private isUniqueConstraintError(error: unknown): boolean {
    if (typeof error !== 'object' || error === null || !('code' in error))
      return false;
    return (error as { code?: unknown }).code === 'P2002';
  }

  private async runWithSerializationRetry<T>(
    operation: () => Promise<T>,
  ): Promise<T> {
    for (let attempt = 1; ; attempt += 1) {
      try {
        return await operation();
      } catch (error) {
        const code =
          typeof error === 'object' && error !== null && 'code' in error
            ? (error as { code?: unknown }).code
            : undefined;
        if (code !== 'P2034' || attempt >= 3) throw error;
      }
    }
  }
}
