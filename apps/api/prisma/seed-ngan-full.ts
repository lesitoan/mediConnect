import 'dotenv/config';
import { hash } from 'bcrypt';
import { PrismaPg } from '@prisma/adapter-pg';
import { deflateSync } from 'node:zlib';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { PrismaClient, type Prisma } from '../src/generated/prisma/client';
import { normalizePhone } from '../src/common/utils/normalize-phone';
import { RoleEnum } from '../src/modules/users/constants/roles.constant';

const PATIENT_PHONE_INPUT = '0339930380';
const PATIENT_PHONE = '+84339930380';
const PATIENT_NAME = 'Trần Ngân';
const PATIENT_CODE = 'PAT-NGAN-033990380';
const DEFAULT_CONSULTATION_FEE = 200_000;
const DIAGNOSTIC_IMAGE_ID = 'c9ce1cc0-16ef-4e98-8e06-000000000005';
const DIAGNOSTIC_IMAGE_NAME = 'Kết quả huyết học.png';
const DIAGNOSTIC_IMAGE_MIME_TYPE = 'image/png';
const CLINIC_TIME_ZONE = 'Asia/Ho_Chi_Minh';
const CLINIC_UTC_OFFSET_HOURS = 7;

const VISITS = [
  {
    appointmentCode: 'MDC-NGAN-HR-0001',
    invoiceId: 'c9ce1cc0-16ef-4e98-8e06-000000000101',
    invoiceCode: 'MDC-NGAN-INV-0001',
    careSessionId: 'c9ce1cc0-16ef-4e98-8e06-000000000001',
    consultationId: 'c9ce1cc0-16ef-4e98-8e06-000000000002',
    diagnosisId: 'c9ce1cc0-16ef-4e98-8e06-000000000003',
    prescriptionItemId: 'c9ce1cc0-16ef-4e98-8e06-000000000004',
    daysAgo: 14,
    reason: 'Khám sức khỏe định kỳ',
    diagnosisName: 'Khám sức khỏe định kỳ',
    diagnosisCode: 'Z00.0',
    diagnosisNotes: 'Tái khám định kỳ theo lịch hẹn.',
    clinicalNotes: 'Người bệnh đến khám định kỳ, sinh hiệu ổn định.',
    service: 'Tổng phân tích tế bào máu',
    purpose: 'Đánh giá các chỉ số huyết học.',
    instructions: 'Lấy mẫu máu tĩnh mạch.',
    result: 'Các chỉ số huyết học trong giới hạn tham chiếu.',
    prescription: {
      name: 'Vitamin D3',
      strength: '1000 IU',
      dose: '1 viên',
      route: 'Đường uống',
      frequency: '1 lần/ngày, sau ăn sáng',
      days: 30,
      quantity: 30,
      instructions: 'Uống sau bữa sáng.',
    },
    hasImage: true,
  },
  {
    appointmentCode: 'MDC-NGAN-HR-0002',
    invoiceId: 'c9ce1cc0-16ef-4e98-8e06-000000000102',
    invoiceCode: 'MDC-NGAN-INV-0002',
    careSessionId: 'c9ce1cc0-16ef-4e98-8e06-000000000006',
    consultationId: 'c9ce1cc0-16ef-4e98-8e06-000000000007',
    diagnosisId: 'c9ce1cc0-16ef-4e98-8e06-000000000008',
    prescriptionItemId: 'c9ce1cc0-16ef-4e98-8e06-000000000009',
    daysAgo: 45,
    reason: 'Theo dõi chỉ số mỡ máu',
    diagnosisName: 'Rối loạn chuyển hóa lipoprotein',
    diagnosisCode: 'E78.5',
    diagnosisNotes: 'Theo dõi định kỳ theo chỉ định.',
    clinicalNotes: 'Đã trao đổi về chế độ ăn và lịch theo dõi.',
    service: 'Định lượng lipid máu',
    purpose: 'Theo dõi các chỉ số lipid máu.',
    instructions: 'Lấy mẫu máu theo quy trình.',
    result: 'Kết quả đã được ghi nhận trong hồ sơ khám.',
    prescription: {
      name: 'Atorvastatin',
      strength: '10 mg',
      dose: '1 viên',
      route: 'Đường uống',
      frequency: '1 lần/ngày, buổi tối',
      days: 30,
      quantity: 30,
      instructions: 'Dùng theo hướng dẫn của bác sĩ.',
    },
    hasImage: false,
  },
  {
    appointmentCode: 'MDC-NGAN-HR-0003',
    invoiceId: 'c9ce1cc0-16ef-4e98-8e06-000000000103',
    invoiceCode: 'MDC-NGAN-INV-0003',
    careSessionId: 'c9ce1cc0-16ef-4e98-8e06-000000000010',
    consultationId: 'c9ce1cc0-16ef-4e98-8e06-000000000011',
    diagnosisId: 'c9ce1cc0-16ef-4e98-8e06-000000000012',
    prescriptionItemId: 'c9ce1cc0-16ef-4e98-8e06-000000000013',
    daysAgo: 90,
    reason: 'Khám và theo dõi huyết áp',
    diagnosisName: 'Tăng huyết áp nguyên phát',
    diagnosisCode: 'I10',
    diagnosisNotes: 'Tiếp tục theo dõi huyết áp tại nhà.',
    clinicalNotes: 'Đã tư vấn theo dõi huyết áp và tái khám.',
    service: 'Điện tâm đồ nghỉ',
    purpose: 'Đánh giá hoạt động điện học của tim.',
    instructions: 'Thực hiện điện tâm đồ 12 chuyển đạo.',
    result: 'Kết quả điện tâm đồ đã được lưu trong hồ sơ.',
    prescription: {
      name: 'Amlodipine',
      strength: '5 mg',
      dose: '1 viên',
      route: 'Đường uống',
      frequency: '1 lần/ngày, buổi sáng',
      days: 30,
      quantity: 30,
      instructions: 'Dùng theo hướng dẫn của bác sĩ.',
    },
    hasImage: false,
  },
] as const;

const DIAGNOSTIC_UNIT_PRICES: Record<string, number> = {
  'Tổng phân tích tế bào máu': 150_000,
  'Định lượng lipid máu': 180_000,
  'Điện tâm đồ nghỉ': 120_000,
};

type ClinicDate = { year: number; month: number; day: number };

const CRC_TABLE = new Uint32Array(256).map((_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) {
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  }
  return value >>> 0;
});

function getLocalDatabaseUrl(): string {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Health-record data cannot be seeded in production.');
  }
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is required.');
  const databaseUrl = new URL(connectionString);
  if (!new Set(['localhost', '127.0.0.1', '[::1]', '::1']).has(databaseUrl.hostname)) {
    throw new Error('Health-record data can only be seeded into local PostgreSQL.');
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
  const readPart = (type: 'year' | 'month' | 'day') => {
    const value = parts.find((part) => part.type === type)?.value;
    if (!value) throw new Error(`Could not determine clinic date ${type}.`);
    return Number(value);
  };
  return {
    year: readPart('year'),
    month: readPart('month'),
    day: readPart('day'),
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
    Date.UTC(date.year, date.month - 1, date.day, hour - CLINIC_UTC_OFFSET_HOURS, minute),
  );
}

function getPatientPhone(): string {
  const phone = normalizePhone(PATIENT_PHONE_INPUT);
  if (typeof phone !== 'string' || phone !== PATIENT_PHONE) {
    throw new Error('Patient phone does not match the backend login format.');
  }
  return phone;
}

function parseWholeVnd(value: unknown, description: string): number {
  if (value === null || value === undefined) return DEFAULT_CONSULTATION_FEE;
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    throw new Error(`${description} is not a valid VND amount.`);
  }
  if (amount <= 0) return DEFAULT_CONSULTATION_FEE;
  if (!Number.isSafeInteger(amount)) {
    throw new Error(`${description} is outside the supported VND amount range.`);
  }
  return amount;
}

async function removeSeededPatientRecords(
  transaction: Prisma.TransactionClient,
  patientId: string,
): Promise<void> {
  const appointments = await transaction.appointment.findMany({
    where: { patientId },
    select: { id: true },
  });
  const appointmentIds = appointments.map(({ id }) => id);
  if (appointmentIds.length === 0) return;

  const [careSessions, invoices] = await Promise.all([
    transaction.careSession.findMany({
      where: { appointmentId: { in: appointmentIds } },
      select: { id: true },
    }),
    transaction.invoice.findMany({
      where: { appointmentId: { in: appointmentIds } },
      select: { id: true },
    }),
  ]);
  const careSessionIds = careSessions.map(({ id }) => id);
  const invoiceIds = invoices.map(({ id }) => id);
  const consultations = careSessionIds.length
    ? await transaction.consultation.findMany({
        where: { careSessionId: { in: careSessionIds } },
        select: { id: true },
      })
    : [];
  const consultationIds = consultations.map(({ id }) => id);

  if (consultationIds.length > 0) {
    await transaction.review.deleteMany({
      where: { consultationId: { in: consultationIds } },
    });
    await transaction.diagnosis.deleteMany({
      where: { consultationId: { in: consultationIds } },
    });
  }
  if (invoiceIds.length > 0) {
    await transaction.paymentTransaction.deleteMany({
      where: { invoiceId: { in: invoiceIds } },
    });
    await transaction.invoice.deleteMany({
      where: { id: { in: invoiceIds } },
    });
  }
  if (consultationIds.length > 0) {
    await transaction.consultation.deleteMany({
      where: { id: { in: consultationIds } },
    });
  }
  if (careSessionIds.length > 0) {
    await transaction.careSession.deleteMany({
      where: { id: { in: careSessionIds } },
    });
  }
  await transaction.appointment.deleteMany({
    where: { id: { in: appointmentIds } },
  });
}

async function getInitialPasswordHash(): Promise<string> {
  const password = process.env.PATIENT_NGAN_PASSWORD;
  if (!password) {
    throw new Error('PATIENT_NGAN_PASSWORD is required when creating a patient account.');
  }
  return hash(password, 12);
}

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBuffer = Buffer.from(type, 'ascii');
  const checksumData = Buffer.concat([typeBuffer, data]);
  let checksum = 0xffffffff;
  for (const byte of checksumData) {
    checksum = (CRC_TABLE[(checksum ^ byte) & 0xff] ?? 0) ^ (checksum >>> 8);
  }
  checksum = (checksum ^ 0xffffffff) >>> 0;
  const chunk = Buffer.allocUnsafe(data.length + 12);
  chunk.writeUInt32BE(data.length, 0);
  typeBuffer.copy(chunk, 4);
  data.copy(chunk, 8);
  chunk.writeUInt32BE(checksum, data.length + 8);
  return chunk;
}

function createLabTrendPng(): Buffer {
  const width = 320;
  const height = 180;
  const stride = 1 + width * 4;
  const pixels = Buffer.alloc(height * stride);

  for (let y = 0; y < height; y += 1) {
    const row = y * stride;
    pixels[row] = 0;
    for (let x = 0; x < width; x += 1) {
      const offset = row + 1 + x * 4;
      const curve = 92 + Math.sin(x / 23) * 24 + Math.sin(x / 9) * 5;
      const isGrid = x % 40 === 0 || y % 30 === 0;
      const isCurve = Math.abs(y - curve) <= 1;
      if (isCurve) {
        pixels[offset] = 0;
        pixels[offset + 1] = 91;
        pixels[offset + 2] = 141;
      } else if (isGrid) {
        pixels[offset] = 226;
        pixels[offset + 1] = 235;
        pixels[offset + 2] = 242;
      } else {
        pixels[offset] = 255;
        pixels[offset + 1] = 255;
        pixels[offset + 2] = 255;
      }
      pixels[offset + 3] = 255;
    }
  }

  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(pixels)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

async function storeDiagnosticImage(image: Buffer): Promise<void> {
  const directory = resolve(
    process.env.DIAGNOSTIC_RESULTS_STORAGE_DIR ||
      join(process.cwd(), 'uploads', 'diagnostic-results'),
  );
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, `${DIAGNOSTIC_IMAGE_ID}.png`), image, {
    mode: 0o600,
  });
}

async function main(): Promise<void> {
  const connectionString = getLocalDatabaseUrl();
  const schema = new URL(connectionString).searchParams.get('schema') || 'public';
  const prisma = new PrismaClient({
    adapter: new PrismaPg(
      { connectionString, connectionTimeoutMillis: 5000 },
      { schema },
    ),
  });

  try {
    const phone = getPatientPhone();
    const image = createLabTrendPng();
    await prisma.$transaction(async (transaction) => {
      const patientRole = await transaction.role.findUniqueOrThrow({
        where: { name: RoleEnum.PATIENT },
      });
      if (patientRole.status !== 'ACTIVE' || patientRole.deletedAt !== null) {
        throw new Error('The patient role is disabled.');
      }

      const existingUser = await transaction.user.findUnique({ where: { phone } });
      if (existingUser && existingUser.roleId !== patientRole.id) {
        throw new Error('The requested phone number belongs to a non-patient account.');
      }
      if (
        existingUser &&
        (existingUser.status !== 'ACTIVE' || existingUser.deletedAt !== null)
      ) {
        throw new Error('The existing patient account is not active.');
      }
      const existingPatient = existingUser
        ? await transaction.patient.findUnique({
            where: { userId: existingUser.id },
            select: { id: true },
          })
        : null;
      if (existingPatient) {
        await removeSeededPatientRecords(transaction, existingPatient.id);
      }

      const now = new Date();
      const user = existingUser
        ? await transaction.user.update({
            where: { id: existingUser.id },
            data: { fullName: PATIENT_NAME },
            select: { id: true },
          })
        : await transaction.user.create({
            data: {
              fullName: PATIENT_NAME,
              phone,
              phoneVerifiedAt: now,
              passwordHash: await getInitialPasswordHash(),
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

      const doctors = await transaction.doctor.findMany({
        where: {
          isActive: true,
          specialty: { isActive: true },
          user: { status: 'ACTIVE', deletedAt: null },
        },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          userId: true,
          specialtyId: true,
          specialty: {
            select: {
              name: true,
              roomCode: true,
              consultationFee: true,
            },
          },
          user: { select: { fullName: true } },
        },
      });
      const doctorsBySpecialty = Array.from(
        new Map<string, (typeof doctors)[number]>(
          doctors.map((doctor) => [doctor.specialtyId, doctor] as const),
        ).values(),
      );
      if (doctorsBySpecialty.length === 0) {
        throw new Error('No active doctor and specialty are available.');
      }

      const checkInUser = await transaction.user.findFirst({
        where: {
          status: 'ACTIVE',
          deletedAt: null,
          role: { name: { in: [RoleEnum.RECEPTIONIST, RoleEnum.ADMIN] } },
        },
        orderBy: { createdAt: 'asc' },
        select: { id: true, fullName: true },
      });
      if (!checkInUser) {
        throw new Error('An active receptionist or admin account is required for check-in data.');
      }

      await storeDiagnosticImage(image);
      const today = getClinicDate(now);
      for (const [index, visit] of VISITS.entries()) {
        const existingAppointment = await transaction.appointment.findUnique({
          where: { appointmentCode: visit.appointmentCode },
          select: { patientId: true },
        });
        if (existingAppointment && existingAppointment.patientId !== patient.id) {
          throw new Error(`Appointment ${visit.appointmentCode} belongs to another patient.`);
        }
        const appointment = await transaction.appointment.upsert({
          where: { appointmentCode: visit.appointmentCode },
          create: {
            appointmentCode: visit.appointmentCode,
            patientId: patient.id,
            bookingSource: 'PATIENT',
            status: 'CONFIRMED',
            createdBy: user.id,
            reason: visit.reason,
          },
          update: {
            patientId: patient.id,
            bookingSource: 'PATIENT',
            status: 'CONFIRMED',
            createdBy: user.id,
            reason: visit.reason,
            cancellationReason: null,
            cancelledBy: null,
            cancelledAt: null,
          },
          select: { id: true },
        });
        const doctor = doctorsBySpecialty[index] ?? doctorsBySpecialty[0];
        if (!doctor) throw new Error('No active doctor and specialty are available.');
        const clinicDate = addDays(today, -visit.daysAgo);
        const scheduleStartsAt = toClinicTime(clinicDate, 8);
        const scheduleEndsAt = toClinicTime(clinicDate, 12);
        const schedule =
          (await transaction.doctorSchedule.findFirst({
            where: {
              doctorId: doctor.id,
              startsAt: scheduleStartsAt,
              endsAt: scheduleEndsAt,
              status: 'PUBLISHED',
            },
            select: { id: true },
          })) ??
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

        const existingSession = await transaction.careSession.findFirst({
          where: { appointmentId: appointment.id },
          select: { id: true },
        });
        if (existingSession && existingSession.id !== visit.careSessionId) {
          throw new Error(`Appointment ${visit.appointmentCode} already has another care session.`);
        }
        const existingFixedSession = await transaction.careSession.findUnique({
          where: { id: visit.careSessionId },
          select: { appointmentId: true },
        });
        if (existingFixedSession && existingFixedSession.appointmentId !== appointment.id) {
          throw new Error(`Care session ${visit.careSessionId} belongs to another appointment.`);
        }
        const existingConsultation = await transaction.consultation.findUnique({
          where: { careSessionId: visit.careSessionId },
          select: { id: true },
        });
        if (existingConsultation && existingConsultation.id !== visit.consultationId) {
          throw new Error(`Care session ${visit.careSessionId} already has another consultation.`);
        }

        let slot: { id: string } | null = null;
        for (const slotMinute of [9 * 60, 9 * 60 + 30, 10 * 60, 10 * 60 + 30, 11 * 60]) {
          const startsAt = toClinicTime(
            clinicDate,
            Math.floor(slotMinute / 60),
            slotMinute % 60,
          );
          const existingSlot = await transaction.appointmentSlot.findUnique({
            where: {
              doctorScheduleId_startsAt: {
                doctorScheduleId: schedule.id,
                startsAt,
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
          ) continue;
          slot = existingSlot
            ? { id: existingSlot.id }
            : await transaction.appointmentSlot.create({
                data: {
                  doctorScheduleId: schedule.id,
                  startsAt,
                  endsAt: new Date(startsAt.getTime() + 30 * 60 * 1000),
                },
                select: { id: true },
              });
          break;
        }
        if (!slot) {
          throw new Error(`No free appointment slot is available for ${visit.appointmentCode}.`);
        }

        const queueDate = new Date(
          Date.UTC(clinicDate.year, clinicDate.month - 1, clinicDate.day),
        );
        const maximumQueueNumber = await transaction.careSession.aggregate({
          where: {
            specialtyId: doctor.specialtyId,
            queueDate,
            queueNumber: { not: null },
            ...(existingSession ? { id: { not: existingSession.id } } : {}),
          },
          _max: { queueNumber: true },
        });
        const queueNumber = (maximumQueueNumber._max.queueNumber ?? 0) + 1;
        const checkedInAt = toClinicTime(clinicDate, 8, 40);
        const calledAt = toClinicTime(clinicDate, 9);
        const startedAt = toClinicTime(clinicDate, 9, 5);
        const completedAt = toClinicTime(clinicDate, 9, 35);

        await transaction.careSession.upsert({
          where: { id: visit.careSessionId },
          create: {
            id: visit.careSessionId,
            appointmentId: appointment.id,
            appointmentSlotId: slot.id,
            specialtyId: doctor.specialtyId,
            status: 'SCHEDULED',
          },
          update: {
            appointmentId: appointment.id,
            appointmentSlotId: slot.id,
            specialtyId: doctor.specialtyId,
            status: 'SCHEDULED',
            checkedInAt: null,
            checkedInBy: null,
            queueDate: null,
            queueNumber: null,
            queuePosition: null,
            priorityType: null,
            skipCount: 0,
            skippedAt: null,
            calledAt: null,
          },
        });
        await transaction.careSession.update({
          where: { id: visit.careSessionId },
          data: {
            status: 'CHECKED_IN',
            checkedInAt,
            checkedInBy: checkInUser.id,
            queueDate,
            queueNumber,
            queuePosition: queueNumber,
            priorityType: 'APPOINTMENT_ON_TIME',
          },
        });
        await transaction.careSession.update({
          where: { id: visit.careSessionId },
          data: { status: 'WAITING' },
        });
        await transaction.careSession.update({
          where: { id: visit.careSessionId },
          data: { status: 'CALLED', calledAt },
        });
        await transaction.careSession.update({
          where: { id: visit.careSessionId },
          data: { status: 'IN_CONSULTATION' },
        });

        const orderRef = visit.service;
        const returnedAt = toClinicTime(clinicDate, 9, 25).toISOString();
        const medication = {
          id: visit.prescriptionItemId,
          ...visit.prescription,
        };
        const resultFile = {
          id: DIAGNOSTIC_IMAGE_ID,
          name: DIAGNOSTIC_IMAGE_NAME,
          mimeType: DIAGNOSTIC_IMAGE_MIME_TYPE,
          size: image.length,
          uploadedAt: returnedAt,
          orderRef,
        };
        const resultImages = visit.hasImage
          ? [{
              id: resultFile.id,
              name: resultFile.name,
              mimeType: resultFile.mimeType,
              size: resultFile.size,
              uploadedAt: resultFile.uploadedAt,
            }]
          : [];
        const initialLabNotes = JSON.stringify({
          orders: [{
            service: orderRef,
            purpose: visit.purpose,
            instructions: visit.instructions,
            status: 'IN_PROGRESS',
            orderedAt: startedAt.toISOString(),
            receivedAt: toClinicTime(clinicDate, 9, 15).toISOString(),
            draftResult: '',
          }],
          reason: visit.reason,
          notes: visit.clinicalNotes,
          orderedAt: startedAt.toISOString(),
          results: [],
          resultFiles: [],
        });
        const completedLabNotes = JSON.stringify({
          orders: [{
            service: orderRef,
            purpose: visit.purpose,
            instructions: visit.instructions,
            status: 'COMPLETED',
            orderedAt: startedAt.toISOString(),
            receivedAt: toClinicTime(clinicDate, 9, 15).toISOString(),
            completedAt: returnedAt,
            draftResult: '',
          }],
          reason: visit.reason,
          notes: visit.clinicalNotes,
          orderedAt: startedAt.toISOString(),
          results: [{
            orderRef,
            result: visit.result,
            source: 'Phòng xét nghiệm',
            returnedAt,
            recordedBy: checkInUser.id,
            recordedByName: checkInUser.fullName,
            images: resultImages,
          }],
          resultFiles: visit.hasImage ? [resultFile] : [],
        });

        const consultation = await transaction.consultation.upsert({
          where: { careSessionId: visit.careSessionId },
          create: {
            id: visit.consultationId,
            careSessionId: visit.careSessionId,
            clinicalNotes: visit.clinicalNotes,
            labOrderNotes: initialLabNotes,
            startedAt,
          },
          update: {
            clinicalNotes: visit.clinicalNotes,
            labOrderNotes: initialLabNotes,
            startedAt,
            completedAt: null,
            lockedAt: null,
          },
          select: { id: true },
        });
        const existingDiagnosis = await transaction.diagnosis.findFirst({
          where: { consultationId: consultation.id, isPrimary: true },
          select: { id: true },
        });
        if (existingDiagnosis) {
          await transaction.diagnosis.update({
            where: { id: existingDiagnosis.id },
            data: {
              diagnosisName: visit.diagnosisName,
              diagnosisCode: visit.diagnosisCode,
              isPrimary: true,
              notes: visit.diagnosisNotes,
            },
          });
        } else {
          await transaction.diagnosis.create({
            data: {
              id: visit.diagnosisId,
              consultationId: consultation.id,
              diagnosisName: visit.diagnosisName,
              diagnosisCode: visit.diagnosisCode,
              isPrimary: true,
              notes: visit.diagnosisNotes,
            },
          });
        }

        await transaction.careSession.update({
          where: { id: visit.careSessionId },
          data: { status: 'WAITING_LAB' },
        });
        await transaction.consultation.update({
          where: { id: consultation.id },
          data: {
            labOrderNotes: completedLabNotes,
            labResultNotes: visit.result,
          },
        });
        await transaction.careSession.update({
          where: { id: visit.careSessionId },
          data: { status: 'IN_CONSULTATION' },
        });
        await transaction.consultation.update({
          where: { id: consultation.id },
          data: {
            prescription: [medication],
            completedAt,
            lockedAt: completedAt,
          },
        });
        await transaction.careSession.update({
          where: { id: visit.careSessionId },
          data: { status: 'COMPLETED' },
        });

        const consultationFee = parseWholeVnd(
          doctor.specialty.consultationFee,
          `Consultation fee for ${doctor.specialty.name}`,
        );
        const diagnosticUnitPrice = DIAGNOSTIC_UNIT_PRICES[orderRef];
        if (!diagnosticUnitPrice) {
          throw new Error(`No demo price is defined for diagnostic service "${orderRef}".`);
        }
        const charges: Array<Record<string, string | number>> = [
          {
            code: 'CONSULTATION_FEE',
            label: `Phí khám ${doctor.specialty.name}`,
            specialtyId: doctor.specialtyId,
            specialtyName: doctor.specialty.name,
            quantity: 1,
            unitPrice: String(consultationFee),
            amount: String(consultationFee),
          },
          {
            code: 'DIAGNOSTIC_SERVICE',
            label: orderRef,
            serviceName: orderRef,
            specialtyId: doctor.specialtyId,
            specialtyName: doctor.specialty.name,
            purpose: visit.purpose,
            quantity: 1,
            unitPrice: String(diagnosticUnitPrice),
            amount: String(diagnosticUnitPrice),
          },
        ];
        const totalAmount = consultationFee + diagnosticUnitPrice;
        if (!Number.isSafeInteger(totalAmount) || totalAmount <= 0) {
          throw new Error(`Invoice total for ${visit.invoiceCode} is invalid.`);
        }

        const invoice = await transaction.invoice.create({
          data: {
            id: visit.invoiceId,
            invoiceCode: visit.invoiceCode,
            appointmentId: appointment.id,
            consultationId: consultation.id,
            currency: 'VND',
            chargeDetails: charges,
            totalAmount: String(totalAmount),
            status: 'OPEN',
            createdAt: completedAt,
          },
          select: { id: true },
        });
        await transaction.paymentTransaction.create({
          data: {
            invoiceId: invoice.id,
            provider: 'COUNTER',
            idempotencyKey: `${visit.invoiceCode}-COUNTER-PAYMENT`,
            transactionType: 'PAYMENT',
            amount: String(totalAmount),
            status: 'SUCCESS',
            occurredAt: new Date(completedAt.getTime() + 60_000),
            reconciliationNote: 'Thanh toán hóa đơn tại quầy.',
          },
        });
      }

      const skippedDoctor = doctorsBySpecialty[0];
      if (!skippedDoctor) throw new Error('No active doctor and specialty are available.');
      const skippedAppointmentCode = 'MDC-NGAN-SKIP-01';
      const existingSkippedAppointment = await transaction.appointment.findUnique({
        where: { appointmentCode: skippedAppointmentCode },
        select: { patientId: true },
      });
      if (existingSkippedAppointment && existingSkippedAppointment.patientId !== patient.id) {
        throw new Error(`Appointment ${skippedAppointmentCode} belongs to another patient.`);
      }

      const skippedClinicDate = addDays(today, -7);
      const skippedScheduleStartsAt = toClinicTime(skippedClinicDate, 13);
      const skippedScheduleEndsAt = toClinicTime(skippedClinicDate, 18);
      const skippedSchedule =
        (await transaction.doctorSchedule.findFirst({
          where: {
            doctorId: skippedDoctor.id,
            startsAt: skippedScheduleStartsAt,
            endsAt: skippedScheduleEndsAt,
            status: 'PUBLISHED',
          },
          select: { id: true },
        })) ??
        (await transaction.doctorSchedule.create({
          data: {
            doctorId: skippedDoctor.id,
            startsAt: skippedScheduleStartsAt,
            endsAt: skippedScheduleEndsAt,
            scheduleType: 'REGULAR',
            status: 'PUBLISHED',
            slotDurationMinutes: 30,
            createdBy: skippedDoctor.userId,
            publishedAt: now,
          },
          select: { id: true },
        }));

      let skippedSlot: { id: string } | null = null;
      for (let slotMinute = 13 * 60 + 30; slotMinute < 18 * 60; slotMinute += 30) {
        const startsAt = toClinicTime(
          skippedClinicDate,
          Math.floor(slotMinute / 60),
          slotMinute % 60,
        );
        const existingSlot = await transaction.appointmentSlot.findUnique({
          where: {
            doctorScheduleId_startsAt: {
              doctorScheduleId: skippedSchedule.id,
              startsAt,
            },
          },
          select: {
            id: true,
            isBlocked: true,
            careSessions: { select: { id: true } },
          },
        });
        if (existingSlot?.isBlocked || existingSlot?.careSessions.length) continue;
        skippedSlot = existingSlot
          ? { id: existingSlot.id }
          : await transaction.appointmentSlot.create({
              data: {
                doctorScheduleId: skippedSchedule.id,
                startsAt,
                endsAt: new Date(startsAt.getTime() + 30 * 60_000),
              },
              select: { id: true },
            });
        break;
      }
      if (!skippedSlot) {
        throw new Error(`No free appointment slot is available for ${skippedAppointmentCode}.`);
      }

      const skippedAppointment = await transaction.appointment.upsert({
        where: { appointmentCode: skippedAppointmentCode },
        create: {
          appointmentCode: skippedAppointmentCode,
          patientId: patient.id,
          bookingSource: 'PATIENT',
          status: 'CONFIRMED',
          createdBy: user.id,
          reason: 'Bệnh nhân không nghe máy khi được gọi khám.',
        },
        update: {
          patientId: patient.id,
          bookingSource: 'PATIENT',
          status: 'CONFIRMED',
          createdBy: user.id,
          reason: 'Bệnh nhân không nghe máy khi được gọi khám.',
          cancellationReason: null,
          cancelledBy: null,
          cancelledAt: null,
        },
        select: { id: true },
      });
      const skippedQueueDate = new Date(
        Date.UTC(skippedClinicDate.year, skippedClinicDate.month - 1, skippedClinicDate.day),
      );
      const skippedQueueNumberResult = await transaction.careSession.aggregate({
        where: {
          specialtyId: skippedDoctor.specialtyId,
          queueDate: skippedQueueDate,
          queueNumber: { not: null },
        },
        _max: { queueNumber: true },
      });
      const skippedQueueNumber = (skippedQueueNumberResult._max.queueNumber ?? 0) + 1;
      const skippedCheckedInAt = toClinicTime(skippedClinicDate, 13, 5);
      const skippedCalledAt = toClinicTime(skippedClinicDate, 13, 15);
      const skippedAt = new Date(skippedCalledAt.getTime() + 3 * 60_000);

      await transaction.careSession.create({
        data: {
          appointmentId: skippedAppointment.id,
          appointmentSlotId: skippedSlot.id,
          specialtyId: skippedDoctor.specialtyId,
          status: 'SKIPPED',
          checkedInAt: skippedCheckedInAt,
          checkedInBy: checkInUser.id,
          queueDate: skippedQueueDate,
          queueNumber: skippedQueueNumber,
          queuePosition: skippedQueueNumber,
          priorityType: 'APPOINTMENT_ON_TIME',
          skipCount: 1,
          calledAt: skippedCalledAt,
          skippedAt,
        },
      });
    }, { timeout: 60000 });
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : 'Ngân full-flow seed failed.',
  );
  process.exitCode = 1;
});
