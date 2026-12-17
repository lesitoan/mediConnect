import { ConflictException } from '@nestjs/common';
import { describe, expect, it, jest } from '@jest/globals';
import {
  CHECK_IN_GRACE_MS,
  getExpiredCheckInCutoff,
  isCheckInExpired,
} from '../../common/utils/check-in-grace';
import {
  AppointmentStatus,
  CareSessionStatus,
} from '../../generated/prisma/enums';
import type { Prisma } from '../../generated/prisma/client';
import type { AuditLogsService } from '../audit-logs/audit-logs.service';
import type { NotificationsService } from '../notifications/notifications.service';
import type { CurrentUserDto } from '../users/dto/responses/current-user.dto';
import type { AppointmentsRepository } from './appointments.repository';
import { AppointmentsService } from './appointments.service';

const createAsyncMock = () =>
  jest.fn<(...args: unknown[]) => Promise<unknown>>();

describe('AppointmentsService booking & check-in grace rules', () => {
  const tx = {
    leaveRequest: {
      count: jest.fn<(...args: unknown[]) => Promise<number>>(),
    },
    careSession: {
      count: jest.fn<(...args: unknown[]) => Promise<number>>(),
      updateMany: jest.fn<(...args: unknown[]) => Promise<{ count: number }>>(),
    },
  };
  const repository = {
    findPatientByUserId: createAsyncMock(),
    expireMissedCheckInsForPatient: createAsyncMock(),
    findPatientAppointments: createAsyncMock(),
    findPatientAppointment: createAsyncMock(),
    findSlotForBooking: createAsyncMock(),
    closeUnfinishedSessionsBefore: createAsyncMock(),
    createAppointment: createAsyncMock(),
    createCareSession: createAsyncMock(),
    transaction: jest.fn(
      async <T>(callback: (client: typeof tx) => Promise<T>) => callback(tx),
    ),
  };
  const audit = { record: jest.fn() };
  const notifications = { notifyAppointmentChange: jest.fn() };
  const service = new AppointmentsService(
    repository as unknown as AppointmentsRepository,
    audit as unknown as AuditLogsService,
    notifications as unknown as NotificationsService,
  );
  const user = {
    id: 'user-1',
    name: 'Test Patient',
    role: 'PATIENT',
  } as CurrentUserDto;
  const txClient = tx as unknown as Prisma.TransactionClient;

  const makeSlot = (startsAt: Date) => ({
    id: 'slot-1',
    startsAt,
    endsAt: new Date(startsAt.getTime() + 30 * 60 * 1000),
    isBlocked: false,
    careSessions: [],
    doctorSchedule: {
      status: 'PUBLISHED',
      doctorId: 'doctor-1',
      doctor: {
        specialtyId: 'specialty-1',
        isActive: true,
        specialty: { isActive: true },
        user: {
          status: 'ACTIVE',
          deletedAt: null,
          role: { name: 'DOCTOR', status: 'ACTIVE', deletedAt: null },
        },
      },
    },
  });

  beforeEach(() => {
    jest.clearAllMocks();
    repository.findPatientByUserId.mockResolvedValue({ id: 'patient-1' });
    repository.expireMissedCheckInsForPatient.mockResolvedValue({ count: 0 });
    repository.closeUnfinishedSessionsBefore.mockResolvedValue({ count: 0 });
    tx.leaveRequest.count.mockResolvedValue(0);
    tx.careSession.count.mockResolvedValue(0);
    tx.careSession.updateMany.mockResolvedValue({ count: 0 });
    repository.createAppointment.mockResolvedValue({
      id: 'appt-1',
      status: AppointmentStatus.CONFIRMED,
    });
    repository.createCareSession.mockResolvedValue({
      id: 'cs-1',
      status: CareSessionStatus.SCHEDULED,
    });
    repository.findPatientAppointment.mockResolvedValue({ id: 'appt-1' });
  });

  it('allows booking the next available slot within 2 hours without advance notice restriction', async () => {
    const soon = new Date(Date.now() + 5 * 60 * 1000);
    repository.findSlotForBooking.mockResolvedValue(makeSlot(soon));

    const result = await service.book({ appointmentSlotId: 'slot-1' }, user);

    expect(result).toEqual({ id: 'appt-1' });
    expect(repository.createAppointment).toHaveBeenCalledTimes(1);
  });

  it('rejects booking a slot that has already started or passed', async () => {
    const past = new Date(Date.now() - 60 * 1000);
    repository.findSlotForBooking.mockResolvedValue(makeSlot(past));

    await expect(
      service.book({ appointmentSlotId: 'slot-1' }, user),
    ).rejects.toThrow(ConflictException);
    expect(repository.createAppointment).not.toHaveBeenCalled();
  });

  it('limits bookings to two active care sessions for the same doctor and clinic day', async () => {
    const now = new Date('2026-12-16T10:00:00+07:00');
    const startsAt = new Date('2026-12-17T09:00:00+07:00');
    tx.careSession.count.mockResolvedValueOnce(0);

    await service.assertPatientDailyDoctorLimit(
      txClient,
      'patient-1',
      'doctor-1',
      startsAt,
      now,
    );

    const [query] = tx.careSession.count.mock.calls[0] as [
      {
        where: {
          appointmentSlot: {
            startsAt: { gte: Date; lt: Date };
            doctorSchedule: { doctorId: string };
          };
          status: { notIn: CareSessionStatus[] };
          appointment: {
            patientId: string;
            status: { not: AppointmentStatus };
          };
        };
      },
    ];
    expect(query.where.appointmentSlot).toMatchObject({
      startsAt: {
        gte: new Date('2026-12-17T00:00:00+07:00'),
        lt: new Date('2026-12-18T00:00:00+07:00'),
      },
      doctorSchedule: { doctorId: 'doctor-1' },
    });
    expect(query.where.status).toEqual({
      notIn: [CareSessionStatus.CANCELLED, CareSessionStatus.NO_SHOW],
    });
    expect(query.where.appointment).toEqual({
      patientId: 'patient-1',
      status: { not: AppointmentStatus.CANCELLED },
    });
  });

  it('rejects booking a third active care session on the same doctor and clinic day', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-16T10:00:00+07:00'));
    repository.findSlotForBooking.mockResolvedValue(
      makeSlot(new Date('2026-12-17T09:00:00+07:00')),
    );
    tx.careSession.count.mockResolvedValueOnce(2);

    try {
      await expect(
        service.book({ appointmentSlotId: 'slot-1' }, user),
      ).rejects.toThrow(ConflictException);
      expect(repository.createAppointment).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it.each([
    ['2026-12-16T17:59:00+07:00', '2026-12-16T00:00:00+07:00'],
    ['2026-12-16T18:00:00+07:00', '2026-12-17T00:00:00+07:00'],
  ])('uses the clinic day-end cutoff at %s', async (now, cutoff) => {
    jest.useFakeTimers().setSystemTime(new Date(now));
    try {
      await service.closeUnfinishedSessionsAtClinicClose();
      expect(repository.closeUnfinishedSessionsBefore).toHaveBeenCalledWith(
        new Date(cutoff),
        undefined,
      );
    } finally {
      jest.useRealTimers();
    }
  });

  it('expires missed check-ins older than 15 minutes before listing patient appointments', async () => {
    repository.findPatientAppointments.mockResolvedValue([]);

    await service.listMine(user);

    expect(repository.closeUnfinishedSessionsBefore).toHaveBeenCalledWith(
      expect.any(Date),
      'patient-1',
    );
    expect(repository.expireMissedCheckInsForPatient).toHaveBeenCalledTimes(1);
    const [patientId, cutoff] = repository.expireMissedCheckInsForPatient.mock
      .calls[0] as [string, Date];
    expect(patientId).toBe('patient-1');
    const expectedCutoff = getExpiredCheckInCutoff(new Date());
    expect(Math.abs(cutoff.getTime() - expectedCutoff.getTime())).toBeLessThan(
      5000,
    );
  });

  it('treats exactly 15 minutes late as still eligible and >15 minutes late as expired', () => {
    const startsAt = new Date('2026-12-04T09:00:00+07:00');
    const exactDeadline = new Date(startsAt.getTime() + CHECK_IN_GRACE_MS);
    const oneMsAfterDeadline = new Date(exactDeadline.getTime() + 1);

    expect(isCheckInExpired(startsAt, exactDeadline)).toBe(false);
    expect(isCheckInExpired(startsAt, oneMsAfterDeadline)).toBe(true);
  });
});
