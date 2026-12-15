import 'dotenv/config';
import assert from 'node:assert/strict';
import { hash } from 'bcrypt';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, Prisma } from '../src/generated/prisma/client';
import { RoleEnum } from '../src/modules/users/constants/roles.constant';
import { seedRbac } from './seed-rbac';

const PATIENT_ACCOUNT = {
  email: 'patient-test@mediconnect.local',
  fullName: 'Bệnh nhân kiểm thử MediConnect',
  password: 'MediConnect123!',
  phone: '+84900000002',
  nationalId: '000000000000',
  patientCode: 'PAT-LOCAL-TEST-001',
  dateOfBirth: new Date('1998-04-15T00:00:00.000Z'),
  address: 'Địa chỉ kiểm thử, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh',
  emergencyContactName: 'Người liên hệ kiểm thử',
  emergencyContactPhone: '+84900000003',
};

const PATIENT_HEALTH_RECORDS = [
  {
    id: '60c01a7b-8a5d-4c85-901d-23a9ce2b7831',
    recordType: 'ALLERGY' as const,
    name: 'Penicillin',
    description: 'Thông tin dị ứng được khai báo cho tài khoản kiểm thử.',
    reaction: 'Nổi mề đay sau khi sử dụng.',
    severity: 'MODERATE' as const,
    status: 'PENDING_CONFIRMATION' as const,
  },
  {
    id: '60c01a7b-8a5d-4c85-901d-23a9ce2b7832',
    recordType: 'MEDICAL_HISTORY' as const,
    name: 'Trào ngược dạ dày - thực quản',
    description:
      'Tiền sử khai báo cho tài khoản kiểm thử; cần được bác sĩ xác nhận.',
    reaction: null,
    severity: null,
    status: 'PENDING_CONFIRMATION' as const,
  },
  {
    id: '60c01a7b-8a5d-4c85-901d-23a9ce2b7833',
    recordType: 'ALLERGY' as const,
    name: 'Phấn hoa',
    description: 'Dữ liệu mẫu đã được bác sĩ xác nhận.',
    reaction: 'Hắt hơi, ngứa mắt.',
    severity: 'MILD' as const,
    status: 'CONFIRMED' as const,
  },
  {
    id: '60c01a7b-8a5d-4c85-901d-23a9ce2b7834',
    recordType: 'MEDICAL_HISTORY' as const,
    name: 'Tiền sử đau đầu',
    description: 'Thông tin minh họa cho tab tiền sử bệnh.',
    reaction: null,
    severity: null,
    status: 'CONFIRMED' as const,
  },
];

const NOTIFICATION_IDS = [
  '60c01a7b-8a5d-4c85-901d-23a9ce2b7841',
  '60c01a7b-8a5d-4c85-901d-23a9ce2b7842',
  '60c01a7b-8a5d-4c85-901d-23a9ce2b7843',
  '60c01a7b-8a5d-4c85-901d-23a9ce2b7844',
  '60c01a7b-8a5d-4c85-901d-23a9ce2b7845',
] as const;

type DemoAppointmentFixture = {
  code: string;
  daysOffset: number;
  hour: number;
  appointmentStatus: 'CONFIRMED' | 'CANCELLED';
  sessionStatus:
    | 'SCHEDULED'
    | 'CANCELLED'
    | 'COMPLETED'
    | 'NO_SHOW'
    | 'INCOMPLETE'
    | 'WAITING_PAYMENT';
  rescheduleCount?: number;
  createConsultation?: boolean;
  invoice?: {
    code: string;
    paymentKey: string;
    totalAmount: number;
    overpayment?: number;
    refundAmount?: number;
    paymentProvider?: 'COUNTER' | 'SEPAY';
    hasReview?: boolean;
    includeHealthDetails?: boolean;
  };
};

const HISTORY_APPOINTMENT_FIXTURES: DemoAppointmentFixture[] = Array.from(
  { length: 12 },
  (_, index) => {
    const suffix = String(index + 1).padStart(2, '0');
    return {
      code: `PAT-APPT-HISTORY-${suffix}`,
      daysOffset: -30 * (index + 1),
      hour: 9 + (index % 3),
      appointmentStatus: 'CONFIRMED',
      sessionStatus: 'COMPLETED',
      invoice: {
        code: `PAT-INVOICE-HISTORY-${suffix}`,
        paymentKey: `PAT-PAYMENT-HISTORY-${suffix}`,
        totalAmount: index % 2 === 0 ? 450000 : 350000,
        ...(index === 1 ? { refundAmount: 50000 } : {}),
        ...(index === 2 ? { overpayment: 25000 } : {}),
        ...(index === 3 ? { paymentProvider: 'SEPAY' as const } : {}),
        ...(index === 0 ? { hasReview: true } : {}),
        ...(index === 1 ? { includeHealthDetails: true } : {}),
      },
    };
  },
);

const DEMO_APPOINTMENTS: DemoAppointmentFixture[] = [
  {
    code: 'PAT-APPT-CANCEL',
    daysOffset: -2,
    hour: 13,
    appointmentStatus: 'CANCELLED',
    sessionStatus: 'CANCELLED',
  },
  {
    code: 'PAT-APPT-PAID',
    daysOffset: -7,
    hour: 9,
    appointmentStatus: 'CONFIRMED',
    sessionStatus: 'COMPLETED',
    invoice: {
      code: 'PAT-INVOICE-PAID',
      paymentKey: 'PAT-PAYMENT-PAID',
      totalAmount: 450000,
      includeHealthDetails: true,
    },
  },
  {
    code: 'PAT-APPT-LIMIT',
    daysOffset: 3,
    hour: 10,
    appointmentStatus: 'CONFIRMED',
    sessionStatus: 'SCHEDULED',
    rescheduleCount: 2,
  },
  {
    code: 'PAT-APPT-CHANGE',
    daysOffset: 5,
    hour: 11,
    appointmentStatus: 'CONFIRMED',
    sessionStatus: 'SCHEDULED',
  },
  {
    code: 'PAT-APPT-NO-SHOW',
    daysOffset: -4,
    hour: 10,
    appointmentStatus: 'CONFIRMED',
    sessionStatus: 'NO_SHOW',
  },
  {
    code: 'PAT-APPT-INCOMPLETE',
    daysOffset: -3,
    hour: 11,
    appointmentStatus: 'CONFIRMED',
    sessionStatus: 'INCOMPLETE',
  },
  {
    code: 'PAT-APPT-WAITPAY',
    daysOffset: -1,
    hour: 14,
    appointmentStatus: 'CONFIRMED',
    sessionStatus: 'WAITING_PAYMENT',
    createConsultation: true,
  },
  ...HISTORY_APPOINTMENT_FIXTURES,
];

type SeededPatientReferences = {
  appointmentIds: Record<string, string>;
};

function getClinicDateAtOffset(
  daysOffset: number,
  hour: number,
  referenceDate = new Date(),
): Date {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(referenceDate);
  const getPart = (type: 'year' | 'month' | 'day') => {
    const value = parts.find((part) => part.type === type)?.value;
    if (!value) throw new Error(`Could not determine clinic date ${type}.`);
    return Number(value);
  };

  return new Date(
    Date.UTC(
      getPart('year'),
      getPart('month') - 1,
      getPart('day') + daysOffset,
      hour - 7,
    ),
  );
}

async function ensureAppointmentSlot(
  transaction: Prisma.TransactionClient,
  doctorScheduleId: string,
  requestedStart: Date,
) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const startsAt = new Date(requestedStart.getTime() + attempt * 30 * 60000);
    const existing = await transaction.appointmentSlot.findFirst({
      where: { doctorScheduleId, startsAt },
      select: {
        id: true,
        isBlocked: true,
        careSessions: { select: { id: true } },
      },
    });
    if (existing) {
      if (!existing.isBlocked && existing.careSessions.length === 0) {
        return { id: existing.id, startsAt };
      }
      continue;
    }

    return transaction.appointmentSlot.create({
      data: {
        doctorScheduleId,
        startsAt,
        endsAt: new Date(startsAt.getTime() + 30 * 60000),
      },
      select: { id: true, startsAt: true },
    });
  }

  throw new Error('Could not find an unused appointment slot for test data.');
}

async function seedDemoAppointments(
  transaction: Prisma.TransactionClient,
  patientId: string,
  userId: string,
): Promise<SeededPatientReferences & { doctorId: string }> {
  const doctorSchedule = await transaction.doctorSchedule.findFirst({
    where: {
      status: 'PUBLISHED',
      doctor: {
        isActive: true,
        specialty: { isActive: true, type: 'CLINICAL' },
        user: { status: 'ACTIVE', deletedAt: null },
      },
    },
    orderBy: { startsAt: 'asc' },
    select: {
      id: true,
      doctor: {
        select: {
          id: true,
          specialtyId: true,
          specialty: { select: { name: true } },
        },
      },
    },
  });
  if (!doctorSchedule) {
    throw new Error(
      'No active published doctor schedule was found. Run seed-clinic.ts and seed-local-schedules.ts first.',
    );
  }

  for (const fixture of DEMO_APPOINTMENTS) {
    const existing = await transaction.appointment.findUnique({
      where: { appointmentCode: fixture.code },
      select: {
        id: true,
        careSessions: {
          select: { id: true, consultation: { select: { id: true } } },
        },
        invoices: { select: { id: true } },
      },
    });
    if (!existing) continue;

    const consultationIds = existing.careSessions.flatMap((session) =>
      session.consultation ? [session.consultation.id] : [],
    );
    if (consultationIds.length > 0) {
      await transaction.patientMedicalRecord.updateMany({
        where: {
          patientId,
          confirmedInConsultationId: { in: consultationIds },
        },
        data: {
          confirmedBy: null,
          confirmedInConsultationId: null,
          confirmedAt: null,
          status: 'PENDING_CONFIRMATION',
        },
      });
      await transaction.diagnosis.deleteMany({
        where: { consultationId: { in: consultationIds } },
      });
      await transaction.review.deleteMany({
        where: { consultationId: { in: consultationIds } },
      });
    }
    for (const invoice of existing.invoices) {
      await transaction.paymentTransaction.deleteMany({
        where: { invoiceId: invoice.id },
      });
      await transaction.invoice.delete({ where: { id: invoice.id } });
    }
    if (consultationIds.length > 0) {
      await transaction.consultation.deleteMany({
        where: { id: { in: consultationIds } },
      });
    }
    await transaction.careSession.deleteMany({
      where: { appointmentId: existing.id },
    });
    await transaction.appointment.delete({ where: { id: existing.id } });
  }

  const now = new Date();
  const appointmentIds: Record<string, string> = {};

  for (const fixture of DEMO_APPOINTMENTS) {
    const appointmentSlot = await ensureAppointmentSlot(
      transaction,
      doctorSchedule.id,
      getClinicDateAtOffset(fixture.daysOffset, fixture.hour, now),
    );
    const appointment = await transaction.appointment.create({
      data: {
        appointmentCode: fixture.code,
        patientId,
        bookingSource: 'PATIENT',
        status: fixture.appointmentStatus,
        rescheduleCount: fixture.rescheduleCount,
        createdBy: userId,
        reason: 'Dữ liệu mẫu phiên khám cho bệnh nhân kiểm thử',
        ...(fixture.appointmentStatus === 'CANCELLED'
          ? {
              cancellationReason: 'Dữ liệu mẫu lịch đã hủy',
              cancelledBy: userId,
              cancelledAt: now,
            }
          : {}),
      },
    });
    appointmentIds[fixture.code] = appointment.id;
    const careSession = await transaction.careSession.create({
      data: {
        appointmentId: appointment.id,
        appointmentSlotId: appointmentSlot.id,
        specialtyId: doctorSchedule.doctor.specialtyId,
        status: fixture.sessionStatus,
      },
    });

    const shouldCreateConsultation =
      fixture.sessionStatus === 'COMPLETED' || fixture.createConsultation;
    if (shouldCreateConsultation) {
      const completedAt = new Date(
        appointmentSlot.startsAt.getTime() + 30 * 60000,
      );
      const labOrderNotes = fixture.invoice?.includeHealthDetails
        ? JSON.stringify({
            patientAdvice:
              'Nội dung minh họa để kiểm thử hiển thị hồ sơ sức khỏe.',
            followUpReason: 'Lịch tái khám mẫu.',
            orders: [
              {
                orderRef: `PAT-LAB-${fixture.code}`,
                service: 'Xét nghiệm minh họa',
                status: 'COMPLETED',
              },
            ],
            results: [
              {
                orderRef: `PAT-LAB-${fixture.code}`,
                result: 'Kết quả mẫu phục vụ kiểm thử giao diện.',
                returnedAt: completedAt.toISOString(),
                images: [],
              },
            ],
          })
        : null;
      const consultation = await transaction.consultation.create({
        data: {
          careSessionId: careSession.id,
          startedAt: appointmentSlot.startsAt,
          completedAt,
          lockedAt: completedAt,
          followUpDate: getClinicDateAtOffset(
            fixture.daysOffset + 30,
            fixture.hour,
            now,
          ),
          clinicalNotes:
            'Dữ liệu mẫu dùng để kiểm thử hồ sơ sức khỏe; không phải hồ sơ y tế thực.',
          prescription: fixture.invoice?.includeHealthDetails
            ? [
                {
                  id: 'DEMO-MED-001',
                  name: 'Thuốc minh họa',
                  strength: '500 mg',
                  dose: '1 viên',
                  route: 'Đường uống',
                  frequency: 'Ngày 2 lần',
                  days: 3,
                  quantity: 6,
                  instructions:
                    'Dữ liệu mẫu, không sử dụng để điều trị thực tế.',
                },
              ]
            : undefined,
          labOrderNotes,
        },
      });

      if (fixture.sessionStatus === 'COMPLETED') {
        await transaction.diagnosis.create({
          data: {
            consultationId: consultation.id,
            diagnosisName: 'Kết quả thăm khám mẫu',
            diagnosisCode: 'DEMO-001',
            isPrimary: true,
            notes: 'Dữ liệu minh họa để kiểm thử hồ sơ sức khỏe.',
          },
        });
      }

      if (fixture.invoice) {
        const invoice = await transaction.invoice.create({
          data: {
            invoiceCode: fixture.invoice.code,
            appointmentId: appointment.id,
            consultationId: consultation.id,
            totalAmount: fixture.invoice.totalAmount,
            chargeDetails: [
              {
                code: 'CONSULTATION_FEE',
                specialtyId: doctorSchedule.doctor.specialtyId,
                specialtyName: doctorSchedule.doctor.specialty.name,
                quantity: 1,
                unitPrice: String(fixture.invoice.totalAmount),
                amount: String(fixture.invoice.totalAmount),
              },
            ],
            status: 'OPEN',
          },
        });
        await transaction.paymentTransaction.create({
          data: {
            invoiceId: invoice.id,
            provider: fixture.invoice.paymentProvider ?? 'COUNTER',
            idempotencyKey: fixture.invoice.paymentKey,
            transactionType: 'PAYMENT',
            amount:
              fixture.invoice.totalAmount + (fixture.invoice.overpayment ?? 0),
            status: 'SUCCESS',
            occurredAt: completedAt,
          },
        });
        if (fixture.invoice.refundAmount) {
          await transaction.paymentTransaction.create({
            data: {
              invoiceId: invoice.id,
              provider: 'COUNTER',
              idempotencyKey: `${fixture.invoice.paymentKey}-REFUND`,
              transactionType: 'REFUND',
              amount: fixture.invoice.refundAmount,
              status: 'SUCCESS',
              occurredAt: new Date(completedAt.getTime() + 60 * 60000),
            },
          });
        }
        if (fixture.invoice.hasReview) {
          await transaction.review.create({
            data: {
              consultationId: consultation.id,
              doctorRating: 4,
              serviceRating: 5,
              criteriaRatings: {
                doctor: 4,
                waiting: 5,
                facility: 4,
                guidance: 5,
              },
              comment: 'Đánh giá mẫu để kiểm thử luồng xem và chỉnh sửa.',
            },
          });
        }
      }
    }
  }

  return {
    doctorId: doctorSchedule.doctor.id,
    appointmentIds,
  };
}

async function seedPatientMedicalRecords(
  transaction: Prisma.TransactionClient,
  patientId: string,
  userId: string,
  doctorId: string,
): Promise<void> {
  const confirmedAt = new Date();
  for (const record of PATIENT_HEALTH_RECORDS) {
    const isConfirmed = record.status === 'CONFIRMED';
    const data = {
      ...record,
      patientId,
      createdBy: userId,
      confirmedBy: isConfirmed ? doctorId : null,
      confirmedInConsultationId: null,
      confirmedAt: isConfirmed ? confirmedAt : null,
    };
    await transaction.patientMedicalRecord.upsert({
      where: { id: record.id },
      create: data,
      update: data,
    });
  }
}

function requireFixtureId(ids: Record<string, string>, code: string): string {
  const id = ids[code];
  if (!id) throw new Error(`Missing seeded fixture: ${code}`);
  return id;
}

async function seedPatientNotifications(
  transaction: Prisma.TransactionClient,
  userId: string,
  references: SeededPatientReferences,
): Promise<void> {
  const now = new Date();
  const fixtures = [
    {
      id: NOTIFICATION_IDS[0],
      notificationType: 'APPOINTMENT_CONFIRMED',
      title: 'Lịch khám đã được xác nhận',
      content: 'Đây là thông báo mẫu cho lịch khám sắp tới.',
      referenceType: 'APPOINTMENT',
      referenceId: requireFixtureId(
        references.appointmentIds,
        'PAT-APPT-CHANGE',
      ),
      isRead: false,
    },
    {
      id: NOTIFICATION_IDS[1],
      notificationType: 'PAYMENT_RECEIVED',
      title: 'Thanh toán hóa đơn thành công',
      content: 'Đây là thông báo mẫu cho hóa đơn đã thanh toán.',
      referenceType: 'APPOINTMENT',
      referenceId: requireFixtureId(references.appointmentIds, 'PAT-APPT-PAID'),
      isRead: false,
    },
    {
      id: NOTIFICATION_IDS[2],
      notificationType: 'HEALTH_RECORD_UPDATED',
      title: 'Hồ sơ sức khỏe đã được cập nhật',
      content: 'Một mục hồ sơ mẫu đã được bác sĩ xác nhận.',
      referenceType: null,
      referenceId: null,
      isRead: false,
    },
    {
      id: NOTIFICATION_IDS[3],
      notificationType: 'APPOINTMENT_CANCELLED',
      title: 'Lịch khám đã được hủy',
      content: 'Đây là thông báo mẫu cho lịch khám đã hủy.',
      referenceType: 'APPOINTMENT',
      referenceId: requireFixtureId(
        references.appointmentIds,
        'PAT-APPT-CANCEL',
      ),
      isRead: true,
    },
    {
      id: NOTIFICATION_IDS[4],
      notificationType: 'APPOINTMENT_REMINDER',
      title: 'Nhắc lịch khám',
      content: 'Đây là thông báo mẫu nhắc lịch khám sắp tới.',
      referenceType: 'APPOINTMENT',
      referenceId: requireFixtureId(
        references.appointmentIds,
        'PAT-APPT-LIMIT',
      ),
      isRead: true,
    },
  ];

  for (const [index, fixture] of fixtures.entries()) {
    const createdAt = new Date(now.getTime() - index * 60 * 60000);
    const data = {
      userId,
      notificationType: fixture.notificationType,
      title: fixture.title,
      content: fixture.content,
      referenceType: fixture.referenceType,
      referenceId: fixture.referenceId,
      readAt: fixture.isRead ? new Date(createdAt.getTime() + 5 * 60000) : null,
      createdAt,
    };
    await transaction.notification.upsert({
      where: { id: fixture.id },
      create: { id: fixture.id, ...data },
      update: data,
    });
  }
}

function getLocalDatabaseUrl(): string {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Patient test accounts cannot be seeded in production.');
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is required.');

  const databaseUrl = new URL(connectionString);
  const localHosts = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
  if (!localHosts.has(databaseUrl.hostname)) {
    throw new Error(
      'Patient test accounts can only be seeded into a local PostgreSQL database.',
    );
  }

  return connectionString;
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
    const passwordHash = await hash(PATIENT_ACCOUNT.password, 12);
    await prisma.$transaction(
      async (transaction) => {
        await seedRbac(transaction);
        const patientRole = await transaction.role.findUniqueOrThrow({
          where: { name: RoleEnum.PATIENT },
        });
        assert.ok(
          patientRole.status === 'ACTIVE' && patientRole.deletedAt === null,
          'The patient role is disabled.',
        );

        const now = new Date();
        const user = await transaction.user.upsert({
          where: { email: PATIENT_ACCOUNT.email },
          create: {
            email: PATIENT_ACCOUNT.email,
            fullName: PATIENT_ACCOUNT.fullName,
            phone: PATIENT_ACCOUNT.phone,
            passwordHash,
            passwordChangedAt: now,
            emailVerifiedAt: now,
            status: 'ACTIVE',
            roleId: patientRole.id,
          },
          update: {
            fullName: PATIENT_ACCOUNT.fullName,
            phone: PATIENT_ACCOUNT.phone,
            passwordHash,
            passwordChangedAt: now,
            emailVerifiedAt: now,
            status: 'ACTIVE',
            deletedAt: null,
            roleId: patientRole.id,
          },
        });

        const patient = await transaction.patient.upsert({
          where: { userId: user.id },
          create: {
            userId: user.id,
            patientCode: PATIENT_ACCOUNT.patientCode,
            nationalId: PATIENT_ACCOUNT.nationalId,
            fullName: PATIENT_ACCOUNT.fullName,
            dateOfBirth: PATIENT_ACCOUNT.dateOfBirth,
            gender: 'FEMALE',
            phone: PATIENT_ACCOUNT.phone,
            email: PATIENT_ACCOUNT.email,
            address: PATIENT_ACCOUNT.address,
            emergencyContactName: PATIENT_ACCOUNT.emergencyContactName,
            emergencyContactPhone: PATIENT_ACCOUNT.emergencyContactPhone,
          },
          update: {
            patientCode: PATIENT_ACCOUNT.patientCode,
            nationalId: PATIENT_ACCOUNT.nationalId,
            fullName: PATIENT_ACCOUNT.fullName,
            dateOfBirth: PATIENT_ACCOUNT.dateOfBirth,
            gender: 'FEMALE',
            phone: PATIENT_ACCOUNT.phone,
            email: PATIENT_ACCOUNT.email,
            address: PATIENT_ACCOUNT.address,
            emergencyContactName: PATIENT_ACCOUNT.emergencyContactName,
            emergencyContactPhone: PATIENT_ACCOUNT.emergencyContactPhone,
          },
        });

        const references = await seedDemoAppointments(
          transaction,
          patient.id,
          user.id,
        );
        await seedPatientMedicalRecords(
          transaction,
          patient.id,
          user.id,
          references.doctorId,
        );
        await seedPatientNotifications(transaction, user.id, references);
      },
      { maxWait: 10000, timeout: 30000 },
    );

    console.log(
      `Local patient test account ready. Email: ${PATIENT_ACCOUNT.email}; password: ${PATIENT_ACCOUNT.password}`,
    );
    console.log(
      `Seeded ${DEMO_APPOINTMENTS.length} appointments, ${DEMO_APPOINTMENTS.filter((fixture) => fixture.invoice).length} invoices, ${PATIENT_HEALTH_RECORDS.length} health records, and ${NOTIFICATION_IDS.length} notifications.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : 'Patient seed failed.',
  );
  process.exitCode = 1;
});
