import 'dotenv/config';
import { hash } from 'bcrypt';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, type Prisma } from '../src/generated/prisma/client';
import { normalizePhone } from '../src/common/utils/normalize-phone';
import { RoleEnum } from '../src/modules/users/constants/roles.constant';

const PATIENT_PHONE_INPUT = '0339930380';
const PATIENT_NAME = 'Trần Ngân';
const PATIENT_CODE = 'PAT-NGAN-033990380';
const CLINIC_TIME_ZONE = 'Asia/Ho_Chi_Minh';
const CLINIC_UTC_OFFSET_HOURS = 7;

const APPOINTMENTS = [
  {
    code: 'MDC-NGAN2026-0001',
    careSessionId: '9c821581-1e62-4bb3-9abc-000000000001',
    daysFromToday: 3,
    appointmentStatus: 'CONFIRMED' as const,
    careSessionStatus: 'SCHEDULED' as const,
  },
  {
    code: 'MDC-NGAN2026-0002',
    careSessionId: '9c821581-1e62-4bb3-9abc-000000000002',
    daysFromToday: -7,
    appointmentStatus: 'CONFIRMED' as const,
    careSessionStatus: 'COMPLETED' as const,
  },
  {
    code: 'MDC-NGAN2026-0003',
    careSessionId: '9c821581-1e62-4bb3-9abc-000000000003',
    daysFromToday: -14,
    appointmentStatus: 'CANCELLED' as const,
    careSessionStatus: 'CANCELLED' as const,
  },
] as const;

type ClinicDate = {
  year: number;
  month: number;
  day: number;
};

function getLocalDatabaseUrl(): string {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Patient demo accounts cannot be seeded in production.');
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is required.');

  const databaseUrl = new URL(connectionString);
  const localHosts = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
  if (!localHosts.has(databaseUrl.hostname)) {
    throw new Error(
      'Patient demo accounts can only be seeded into a local PostgreSQL database.',
    );
  }

  return connectionString;
}

function getClinicDate(date: Date): ClinicDate {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: CLINIC_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const getPart = (type: 'year' | 'month' | 'day') => {
    const value = parts.find((part) => part.type === type)?.value;
    if (!value) throw new Error(`Could not determine clinic date ${type}.`);
    return Number(value);
  };

  return {
    year: getPart('year'),
    month: getPart('month'),
    day: getPart('day'),
  };
}

function addDays(date: ClinicDate, days: number): ClinicDate {
  const result = new Date(Date.UTC(date.year, date.month - 1, date.day + days));
  return {
    year: result.getUTCFullYear(),
    month: result.getUTCMonth() + 1,
    day: result.getUTCDate(),
  };
}

function toClinicTime(date: ClinicDate, hour: number, minute = 0): Date {
  return new Date(
    Date.UTC(
      date.year,
      date.month - 1,
      date.day,
      hour - CLINIC_UTC_OFFSET_HOURS,
      minute,
    ),
  );
}

function getPatientPhone(): string {
  const phone = normalizePhone(PATIENT_PHONE_INPUT);
  if (typeof phone !== 'string' || !/^\+84[35789]\d{8}$/.test(phone)) {
    throw new Error('Patient phone does not match the backend login format.');
  }
  return phone;
}

async function getInitialPasswordHash(): Promise<string> {
  const password = process.env.PATIENT_NGAN_PASSWORD;
  if (!password) {
    throw new Error(
      'PATIENT_NGAN_PASSWORD is required when creating a new patient account.',
    );
  }
  return hash(password, 12);
}

async function seedAppointments(
  transaction: Prisma.TransactionClient,
  patientId: string,
  userId: string,
  doctor: {
    id: string;
    userId: string;
    specialtyId: string;
  },
  now: Date,
): Promise<void> {
  const today = getClinicDate(now);

  for (const fixture of APPOINTMENTS) {
    const clinicDate = addDays(today, fixture.daysFromToday);
    const scheduleStartsAt = toClinicTime(clinicDate, 8);
    const scheduleEndsAt = toClinicTime(clinicDate, 12);

    const existingSchedule = await transaction.doctorSchedule.findFirst({
      where: {
        doctorId: doctor.id,
        startsAt: scheduleStartsAt,
        endsAt: scheduleEndsAt,
        status: 'PUBLISHED',
      },
      select: { id: true },
    });
    const schedule =
      existingSchedule ??
      (await transaction.doctorSchedule.create({
        data: {
          doctorId: doctor.id,
          startsAt: scheduleStartsAt,
          endsAt: scheduleEndsAt,
          scheduleType: 'REGULAR',
          status: 'PUBLISHED',
          slotDurationMinutes: 30,
          createdBy: doctor.userId,
          publishedAt: now,
        },
        select: { id: true },
      }));

    const isCancelled = fixture.appointmentStatus === 'CANCELLED';
    const appointment = await transaction.appointment.upsert({
      where: { appointmentCode: fixture.code },
      create: {
        appointmentCode: fixture.code,
        patientId,
        bookingSource: 'PATIENT',
        status: fixture.appointmentStatus,
        createdBy: userId,
        ...(isCancelled
          ? {
              cancellationReason: 'Lịch hẹn mẫu đã được hủy.',
              cancelledBy: userId,
              cancelledAt: now,
            }
          : {}),
      },
      update: {
        patientId,
        bookingSource: 'PATIENT',
        status: fixture.appointmentStatus,
        createdBy: userId,
        cancellationReason: isCancelled
          ? 'Lịch hẹn mẫu đã được hủy.'
          : null,
        cancelledBy: isCancelled ? userId : null,
        cancelledAt: isCancelled ? now : null,
      },
      select: { id: true },
    });

    let slot: { id: string } | null = null;
    for (const slotMinute of [9 * 60, 9 * 60 + 30, 10 * 60, 10 * 60 + 30, 11 * 60, 11 * 60 + 30]) {
      const slotStartsAt = toClinicTime(
        clinicDate,
        Math.floor(slotMinute / 60),
        slotMinute % 60,
      );
      const slotEndsAt = new Date(slotStartsAt.getTime() + 30 * 60 * 1000);
      const existingSlot = await transaction.appointmentSlot.findUnique({
        where: {
          doctorScheduleId_startsAt: {
            doctorScheduleId: schedule.id,
            startsAt: slotStartsAt,
          },
        },
        select: {
          id: true,
          isBlocked: true,
          careSessions: { select: { appointmentId: true } },
        },
      });

      if (
        existingSlot?.isBlocked ||
        existingSlot?.careSessions.some(
          (session) => session.appointmentId !== appointment.id,
        )
      ) {
        continue;
      }

      slot = existingSlot
        ? { id: existingSlot.id }
        : await transaction.appointmentSlot.create({
            data: {
              doctorScheduleId: schedule.id,
              startsAt: slotStartsAt,
              endsAt: slotEndsAt,
            },
            select: { id: true },
          });
      break;
    }

    if (!slot) {
      throw new Error(`No free appointment slot for ${fixture.code}.`);
    }

    await transaction.careSession.upsert({
      where: { id: fixture.careSessionId },
      create: {
        id: fixture.careSessionId,
        appointmentId: appointment.id,
        appointmentSlotId: slot.id,
        specialtyId: doctor.specialtyId,
        status: fixture.careSessionStatus,
      },
      update: {
        appointmentId: appointment.id,
        appointmentSlotId: slot.id,
        specialtyId: doctor.specialtyId,
        status: fixture.careSessionStatus,
      },
    });
  }
}

async function main(): Promise<void> {
  const connectionString = getLocalDatabaseUrl();
  const schema =
    new URL(connectionString).searchParams.get('schema') || 'public';
  const prisma = new PrismaClient({
    adapter: new PrismaPg(
      { connectionString, connectionTimeoutMillis: 5000 },
      { schema },
    ),
  });

  try {
    const phone = getPatientPhone();
    await prisma.$transaction(async (transaction) => {
      const patientRole = await transaction.role.findUniqueOrThrow({
        where: { name: RoleEnum.PATIENT },
      });
      if (patientRole.status !== 'ACTIVE' || patientRole.deletedAt !== null) {
        throw new Error('The patient role is disabled.');
      }
      const existingUser = await transaction.user.findUnique({
        where: { phone },
      });
      if (existingUser && existingUser.roleId !== patientRole.id) {
        throw new Error('The requested phone number belongs to a non-patient account.');
      }

      const passwordHash =
        existingUser?.passwordHash ?? (await getInitialPasswordHash());
      const now = new Date();
      const user = existingUser
        ? await transaction.user.update({
            where: { id: existingUser.id },
            data: {
              fullName: PATIENT_NAME,
              phone,
              phoneVerifiedAt: existingUser.phoneVerifiedAt ?? now,
              status: 'ACTIVE',
              deletedAt: null,
              roleId: patientRole.id,
              passwordHash,
            },
            select: { id: true },
          })
        : await transaction.user.create({
            data: {
              fullName: PATIENT_NAME,
              phone,
              phoneVerifiedAt: now,
              passwordHash,
              status: 'ACTIVE',
              roleId: patientRole.id,
            },
            select: { id: true },
          });

      const patient = await transaction.patient.upsert({
        where: { userId: user.id },
        create: {
          userId: user.id,
          patientCode: PATIENT_CODE,
          fullName: PATIENT_NAME,
          gender: 'FEMALE',
          phone,
        },
        update: {
          patientCode: PATIENT_CODE,
          fullName: PATIENT_NAME,
          phone,
        },
        select: { id: true },
      });

      const doctor = await transaction.doctor.findFirst({
        where: {
          isActive: true,
          specialty: { isActive: true },
          user: { status: 'ACTIVE', deletedAt: null },
        },
        orderBy: { createdAt: 'asc' },
        select: { id: true, userId: true, specialtyId: true },
      });
      if (!doctor) {
        throw new Error(
          'No active doctor and specialty are available for patient appointments.',
        );
      }

      await seedAppointments(transaction, patient.id, user.id, doctor, now);
    });
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : 'Patient Ngân seed failed.',
  );
  process.exitCode = 1;
});