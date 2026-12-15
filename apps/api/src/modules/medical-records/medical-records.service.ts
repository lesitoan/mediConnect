import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PaginationUtils } from '../../common/utils/pagination.utils';
import {
  AllergySeverity,
  MedicalRecordType,
  Prisma,
  UserRole,
} from '../../generated/prisma/client';
import { PermissionEnum } from '../authentication/constants/permissions.constant';
import { PrismaService } from '../database/services/prisma.service';
import { DiagnosticResultFilesService } from '../diagnostic-results/diagnostic-result-files.service';
import { CurrentUserDto } from '../users/dto/responses/current-user.dto';
import { ConsultationQueryDto } from './dto/patient/consultation-query.dto';
import { MedicalRecordQueryDto } from './dto/patient/medical-record-query.dto';
import { CreatePatientAllergyDto } from './dto/patient/create-patient-allergy.dto';

type PatientLabResult = {
  service: string;
  result: string;
  returnedAt: string | null;
  images: { id: string; name: string; mimeType: string }[];
};

const CONSULTATION_CONTEXT_SELECT = {
  id: true,
  status: true,
  appointment: { select: { id: true, appointmentCode: true, status: true } },
  specialty: { select: { id: true, name: true, roomCode: true } },
  appointmentSlot: {
    select: {
      id: true,
      startsAt: true,
      endsAt: true,
      doctorSchedule: {
        select: {
          doctor: {
            select: { id: true, user: { select: { fullName: true } } },
          },
        },
      },
    },
  },
} satisfies Prisma.CareSessionSelect;

const CONSULTATION_SUMMARY_SELECT = {
  id: true,
  careSessionId: true,
  startedAt: true,
  completedAt: true,
  followUpDate: true,
  careSession: { select: CONSULTATION_CONTEXT_SELECT },
  diagnoses: {
    where: { isPrimary: true },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    take: 1,
    select: { diagnosisName: true, diagnosisCode: true },
  },
} satisfies Prisma.ConsultationSelect;

const CONSULTATION_DETAIL_SELECT = {
  id: true,
  careSessionId: true,
  clinicalNotes: true,
  prescription: true,
  labOrderNotes: true,
  labResultNotes: true,
  followUpDate: true,
  startedAt: true,
  completedAt: true,
  lockedAt: true,
  createdAt: true,
  updatedAt: true,
  diagnoses: {
    orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      diagnosisName: true,
      diagnosisCode: true,
      isPrimary: true,
      notes: true,
    },
  },
  careSession: {
    select: {
      ...CONSULTATION_CONTEXT_SELECT,
      appointment: {
        select: {
          id: true,
          appointmentCode: true,
          status: true,
          patient: {
            select: {
              id: true,
              patientCode: true,
              fullName: true,
              dateOfBirth: true,
              gender: true,
            },
          },
        },
      },
    },
  },
} satisfies Prisma.ConsultationSelect;

type ConsultationContext = Prisma.CareSessionGetPayload<{
  select: typeof CONSULTATION_CONTEXT_SELECT;
}>;

function presentContext(session: ConsultationContext) {
  const { doctorSchedule, ...slot } = session.appointmentSlot;
  const { doctor } = doctorSchedule;
  return {
    doctor: { id: doctor.id, fullName: doctor.user.fullName },
    specialty: { id: session.specialty.id, name: session.specialty.name },
    slot,
    room: session.specialty.roomCode,
    careSessionStatus: session.status,
  };
}

@Injectable()
export class MedicalRecordsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: DiagnosticResultFilesService,
  ) {}

  async listRecords(query: MedicalRecordQueryDto, user: CurrentUserDto) {
    this.assertPatient(user);
    const page = new PaginationUtils().extractSkipTakeFromPagination(query);
    const where: Prisma.PatientMedicalRecordWhereInput = {
      patient: { userId: user.id },
      ...(query.recordType ? { recordType: query.recordType } : {}),
      ...(query.status ? { status: query.status } : {}),
    };
    const [items, total] = await this.prisma.$transaction(
      [
        this.prisma.patientMedicalRecord.findMany({
          where,
          select: {
            id: true,
            recordType: true,
            name: true,
            description: true,
            reaction: true,
            severity: true,
            status: true,
            confirmedAt: true,
            createdAt: true,
            updatedAt: true,
          },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          skip: page.skip,
          take: page.take,
        }),
        this.prisma.patientMedicalRecord.count({ where }),
      ],
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
    return {
      items,
      pagination: page.convertPaginationResponseDtoFromTotalRecords(total),
    };
  }

  async createPatientAllergy(
    input: CreatePatientAllergyDto,
    user: CurrentUserDto,
  ) {
    this.assertPatient(user);
    if (!user.permissions.includes(PermissionEnum.MEDICAL_RECORDS_WRITE_ME))
      throw new ForbiddenException(
        'Kh\u00f4ng c\u00f3 quy\u1ec1n c\u1eadp nh\u1eadt ti\u1ec1n s\u1eed v\u00e0 d\u1ecb \u1ee9ng c\u1ee7a ch\u00ednh m\u00ecnh.',
      );
    const patient = await this.prisma.patient.findUnique({
      where: { userId: user.id },
      select: { id: true },
    });
    if (!patient)
      throw new NotFoundException(
        'Ch\u01b0a c\u00f3 h\u1ed3 s\u01a1 b\u1ec7nh nh\u00e2n li\u00ean k\u1ebft.',
      );
    return this.prisma.patientMedicalRecord.create({
      data: {
        patientId: patient.id,
        recordType: MedicalRecordType.ALLERGY,
        name: input.name,
        severity: input.severity ?? AllergySeverity.MILD,
        description: input.description,
        reaction: input.reaction,
        createdBy: user.id,
      },
      select: {
        id: true,
        recordType: true,
        name: true,
        description: true,
        reaction: true,
        severity: true,
        status: true,
        confirmedAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  async listConsultations(query: ConsultationQueryDto, user: CurrentUserDto) {
    const where = this.consultationWhere(user);
    if (
      !!query.startDate !== !!query.endDate ||
      (query.startDate && query.endDate && query.startDate > query.endDate)
    )
      throw new BadRequestException(
        'Ngày bắt đầu và kết thúc phải có cùng nhau, theo thứ tự hợp lệ.',
      );
    if (query.startDate && query.endDate) {
      const end = new Date(`${query.endDate}T00:00:00+07:00`);
      where.startedAt = {
        gte: new Date(`${query.startDate}T00:00:00+07:00`),
        lt: new Date(end.getTime() + 86_400_000),
      };
    }
    const page = new PaginationUtils().extractSkipTakeFromPagination(query);
    const [records, total] = await this.prisma.$transaction(
      [
        this.prisma.consultation.findMany({
          where,
          select: CONSULTATION_SUMMARY_SELECT,
          orderBy: [
            { startedAt: { sort: 'desc', nulls: 'last' } },
            { id: 'desc' },
          ],
          skip: page.skip,
          take: page.take,
        }),
        this.prisma.consultation.count({ where }),
      ],
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
    return {
      items: records.map(
        ({ careSession, diagnoses, followUpDate, ...record }) => ({
          ...record,
          appointmentId: careSession.appointment.id,
          appointmentCode: careSession.appointment.appointmentCode,
          careSessionStatus: careSession.status,
          doctor: presentContext(careSession).doctor,
          specialty: {
            id: careSession.specialty.id,
            name: careSession.specialty.name,
          },
          primaryDiagnosis: diagnoses[0] ?? null,
          followUpDate: followUpDate?.toISOString().slice(0, 10) ?? null,
        }),
      ),
      pagination: page.convertPaginationResponseDtoFromTotalRecords(total),
    };
  }

  async getConsultation(id: string, user: CurrentUserDto) {
    const consultation = await this.prisma.consultation.findFirst({
      where: { ...this.consultationWhere(user), id },
      select: CONSULTATION_DETAIL_SELECT,
    });
    if (!consultation)
      throw new NotFoundException(
        'Không tìm thấy hồ sơ khám đã hoàn tất của bạn.',
      );
    const {
      careSession,
      followUpDate,
      labOrderNotes,
      labResultNotes,
      ...data
    } = consultation;
    const { patient, ...appointment } = careSession.appointment;
    const labResults = this.presentLabResults(labOrderNotes);
    const extracted = this.extractStructuredLabData(labOrderNotes);
    return {
      ...data,
      labOrderNotes: this.sanitizeLabOrderNotes(labOrderNotes),
      labResults,
      patientAdvice: extracted.patientAdvice,
      followUpReason: extracted.followUpReason,
      diagnosticFiles: extracted.diagnosticFiles,
      labResultNotes: labResults.length
        ? labResults
            .map((entry) => `${entry.service}: ${entry.result}`)
            .join('\n')
        : labResultNotes?.trim() || null,
      appointment,
      patient: {
        ...patient,
        dateOfBirth: patient.dateOfBirth?.toISOString().slice(0, 10) ?? null,
      },
      ...presentContext(careSession),
      followUpDate: followUpDate?.toISOString().slice(0, 10) ?? null,
    };
  }

  async readConsultationDiagnosticFile(
    consultationId: string,
    fileId: string,
    user: CurrentUserDto,
  ) {
    const consultation = await this.prisma.consultation.findFirst({
      where: { ...this.consultationWhere(user), id: consultationId },
      select: { labOrderNotes: true },
    });
    if (!consultation) {
      throw new NotFoundException(
        'Không tìm thấy hồ sơ khám đã hoàn tất của bạn.',
      );
    }
    const { diagnosticFiles } = this.extractStructuredLabData(
      consultation.labOrderNotes,
    );
    const matched = diagnosticFiles.find((file) => file.id === fileId);
    if (!matched) {
      throw new NotFoundException('Không tìm thấy tệp kết quả cận lâm sàng.');
    }
    return {
      ...matched,
      buffer: await this.files.read(matched.id, matched.mimeType),
    };
  }

  private extractStructuredLabData(raw: string | null): {
    patientAdvice: string | null;
    followUpReason: string | null;
    diagnosticFiles: Array<{
      id: string;
      name: string;
      mimeType: string;
      size: number;
      uploadedAt: string;
      orderRef: string;
    }>;
  } {
    if (!raw) {
      return {
        patientAdvice: null,
        followUpReason: null,
        diagnosticFiles: [],
      };
    }
    try {
      const parsed: unknown = JSON.parse(raw);
      if (
        typeof parsed !== 'object' ||
        parsed === null ||
        Array.isArray(parsed)
      ) {
        return {
          patientAdvice: null,
          followUpReason: null,
          diagnosticFiles: [],
        };
      }
      const data = parsed as Record<string, unknown>;
      const patientAdvice =
        typeof data.patientAdvice === 'string' && data.patientAdvice.trim()
          ? data.patientAdvice.trim()
          : null;
      const followUpReason =
        typeof data.followUpReason === 'string' && data.followUpReason.trim()
          ? data.followUpReason.trim()
          : null;
      const rawFiles = Array.isArray(data.resultFiles) ? data.resultFiles : [];
      const publishedImageIds = new Set(
        this.presentLabResults(raw).flatMap((result) =>
          result.images.map((image) => image.id),
        ),
      );
      const diagnosticFiles = rawFiles.flatMap((entry) => {
        if (typeof entry !== 'object' || entry === null) return [];
        const record = entry as Record<string, unknown>;
        if (
          typeof record.id !== 'string' ||
          !publishedImageIds.has(record.id) ||
          typeof record.name !== 'string' ||
          typeof record.mimeType !== 'string' ||
          typeof record.size !== 'number' ||
          typeof record.uploadedAt !== 'string'
        ) {
          return [];
        }
        return [
          {
            id: record.id,
            name: record.name,
            mimeType: record.mimeType,
            size: record.size,
            uploadedAt: record.uploadedAt,
            orderRef:
              typeof record.orderRef === 'string' ? record.orderRef : '',
          },
        ];
      });
      return { patientAdvice, followUpReason, diagnosticFiles };
    } catch {
      return {
        patientAdvice: null,
        followUpReason: null,
        diagnosticFiles: [],
      };
    }
  }

  private sanitizeLabOrderNotes(raw: string | null): string | null {
    if (!raw) return null;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (
        typeof parsed !== 'object' ||
        parsed === null ||
        Array.isArray(parsed)
      )
        return null;
      const data = parsed as Record<string, unknown>;
      const services = Array.isArray(data.orders)
        ? (data.orders as unknown[])
            .map((entry) => {
              if (typeof entry !== 'object' || entry === null) return '';
              const service = (entry as Record<string, unknown>).service;
              return typeof service === 'string' ? service : '';
            })
            .filter(Boolean)
        : [];
      return services.length ? services.join('; ') : null;
    } catch {
      return raw;
    }
  }

  async readDiagnosticImage(id: string, fileId: string, user: CurrentUserDto) {
    const record = await this.getConsultation(id, user);
    const image = record.labResults
      .flatMap((entry) => entry.images)
      .find((entry) => entry.id === fileId);
    if (!image)
      throw new NotFoundException(
        'Không tìm thấy ảnh kết quả đã trả trong hồ sơ của bạn.',
      );
    return {
      ...image,
      buffer: await this.files.read(image.id, image.mimeType),
    };
  }

  private presentLabResults(raw: string | null): PatientLabResult[] {
    if (!raw) return [];
    try {
      const parsed: unknown = JSON.parse(raw);
      if (
        typeof parsed !== 'object' ||
        parsed === null ||
        Array.isArray(parsed)
      )
        return [];
      const data = parsed as Record<string, unknown>;
      const isRecord = (value: unknown): value is Record<string, unknown> =>
        typeof value === 'object' && value !== null && !Array.isArray(value);
      const orders = Array.isArray(data.orders)
        ? data.orders.filter(isRecord)
        : [];
      const results = Array.isArray(data.results)
        ? data.results.filter(isRecord)
        : [];
      return results.flatMap((entry): PatientLabResult[] => {
        const ref = typeof entry.orderRef === 'string' ? entry.orderRef : '';
        const order = orders.find(
          (value) => value.orderRef === ref || value.service === ref,
        );
        if (order && order.status !== undefined && order.status !== 'COMPLETED')
          return [];
        const result =
          typeof entry.result === 'string' ? entry.result.trim() : '';
        const images = Array.isArray(entry.images)
          ? entry.images
              .filter(isRecord)
              .flatMap((file) =>
                typeof file.id === 'string' &&
                typeof file.name === 'string' &&
                typeof file.mimeType === 'string' &&
                ['image/jpeg', 'image/png', 'image/webp'].includes(
                  file.mimeType,
                )
                  ? [{ id: file.id, name: file.name, mimeType: file.mimeType }]
                  : [],
              )
          : [];
        if (!result && !images.length) return [];
        const service =
          typeof order?.service === 'string'
            ? order.service
            : ref && !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(ref)
              ? ref
              : 'Kết quả CLS';
        return [
          {
            service,
            result,
            images,
            returnedAt:
              typeof entry.returnedAt === 'string' ? entry.returnedAt : null,
          },
        ];
      });
    } catch {
      return [];
    }
  }

  private consultationWhere(
    user: CurrentUserDto,
  ): Prisma.ConsultationWhereInput {
    this.assertPatient(user);
    return {
      lockedAt: { not: null },
      careSession: {
        status: 'COMPLETED',
        appointment: { patient: { userId: user.id } },
      },
    };
  }

  private assertPatient(user: CurrentUserDto) {
    if (
      user.role !== UserRole.PATIENT ||
      !user.permissions.includes(PermissionEnum.MEDICAL_RECORDS_READ_ME)
    )
      throw new ForbiddenException('Không có quyền xem hồ sơ bệnh án cá nhân.');
  }
}
