import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import type { Prisma } from '../../generated/prisma/client';
import {
  AppointmentBookingSource,
  AppointmentStatus,
  CareSessionPriorityType,
  CareSessionStatus,
  DoctorScheduleStatus,
  PatientGender,
  RoleStatusEnum,
  UserStatus,
} from '../../generated/prisma/enums';
import { PrismaService } from '../database/services/prisma.service';
import {
  getExpiredCheckInCutoff,
  isCheckInExpired,
} from '../../common/utils/check-in-grace';
import { clinicDate, clinicDateString } from '../../common/utils/clinic-date';
import { getCurrentTime } from '../../common/utils/e2e-clock';
import { normalizePhone } from '../../common/utils/normalize-phone';
import { sqlTable } from '../database/utils/sql-table';
import type { CurrentUserDto } from '../users/dto/responses/current-user.dto';
import { RoleEnum } from '../users/constants/roles.constant';
import { SchedulesService } from '../schedules/schedules.service';
import { AppointmentsService } from '../appointments/appointments.service';
import { compareQueueSessions } from '../queues/queues.service';
import {
  ReceptionAppointmentStatus,
  ReceptionAppointmentsQueryDto,
  ReceptionQueueQueryDto,
  WalkInDto,
} from './dto/reception.dto';
import { isWithinReceptionCheckInHours } from './check-in-hours';

const LISTED_SESSION_STATUSES = [
  CareSessionStatus.SCHEDULED,
  CareSessionStatus.CHECKED_IN,
  CareSessionStatus.WAITING,
  CareSessionStatus.NO_SHOW,
] as const;

const QUEUE_SESSION_STATUSES = [
  CareSessionStatus.CHECKED_IN,
  CareSessionStatus.WAITING,
  CareSessionStatus.CALLED,
  CareSessionStatus.SKIPPED,
  CareSessionStatus.IN_CONSULTATION,
  CareSessionStatus.WAITING_LAB,
  CareSessionStatus.PAUSED,
] as const;

const ACCENTED_CHARACTERS =
  'áàảãạăắằẳẵặâấầẩẫậđéèẻẽẹêếềểễệíìỉĩịóòỏõọôốồổỗộơớờởỡợúùủũụưứừửữựýỳỷỹỵ';
const UNACCENTED_CHARACTERS =
  'aaaaaaaaaaaaaaaaadeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyy';

const APPOINTMENT_INCLUDE = {
  patient: {
    select: {
      id: true,
      patientCode: true,
      fullName: true,
      phone: true,
      dateOfBirth: true,
      gender: true,
      nationalId: true,
      address: true,
    },
  },
  invoices: {
    where: { status: 'OPEN' },
    select: {
      id: true,
      totalAmount: true,
      transactions: {
        where: { transactionType: 'PAYMENT', status: 'SUCCESS' },
        select: { amount: true },
      },
    },
  },
  careSessions: {
    where: { status: { in: [...LISTED_SESSION_STATUSES] } },
    orderBy: { appointmentSlot: { startsAt: 'asc' } },
    include: {
      specialty: { select: { id: true, name: true, roomCode: true } },
      appointmentSlot: {
        include: {
          doctorSchedule: {
            include: {
              doctor: {
                select: {
                  id: true,
                  academicTitle: true,
                  qualification: true,
                  user: { select: { fullName: true } },
                  specialty: {
                    select: { id: true, name: true, roomCode: true },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.AppointmentInclude;

type ReceptionAppointment = Prisma.AppointmentGetPayload<{
  include: typeof APPOINTMENT_INCLUDE;
}>;

function timeText(date: Date): string {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

function displayStatus(
  status: CareSessionStatus,
  startsAt: Date,
  now: Date,
): ReceptionAppointmentStatus {
  if (status === CareSessionStatus.NO_SHOW)
    return ReceptionAppointmentStatus.NO_SHOW;
  if (
    status === CareSessionStatus.CHECKED_IN ||
    status === CareSessionStatus.WAITING
  )
    return ReceptionAppointmentStatus.CHECKED_IN;
  return startsAt < now
    ? ReceptionAppointmentStatus.LATE
    : ReceptionAppointmentStatus.WAITING_CHECKIN;
}

@Injectable()
export class ReceptionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly schedules: SchedulesService,
    private readonly appointments: AppointmentsService,
  ) {}

  async listAppointments(query: ReceptionAppointmentsQueryDto) {
    const status = query.tab ?? query.status;
    const searchTerm = query.search ?? query.q;
    const pageSize = query.pageSize ?? query.limit;
    const dateStr = query.date ?? clinicDateString();
    const dateStart = new Date(`${dateStr}T00:00:00+07:00`);
    const dateEnd = new Date(dateStart.getTime() + 86400000);
    const now = getCurrentTime();
    await this.appointments.closeUnfinishedSessionsAtClinicClose(now);
    await this.expireMissedCheckIns(now, { gte: dateStart, lt: dateEnd });
    const lateCutoff = getExpiredCheckInCutoff(now);
    const lateStart = dateStart > lateCutoff ? dateStart : lateCutoff;
    const lateEnd = now < dateEnd ? now : dateEnd;
    const waitingStart = dateStart > now ? dateStart : now;
    const slotStartsAt =
      status === ReceptionAppointmentStatus.LATE
        ? { gte: lateStart, lt: lateEnd }
        : status === ReceptionAppointmentStatus.WAITING_CHECKIN
          ? { gte: waitingStart, lt: dateEnd }
          : { gte: dateStart, lt: dateEnd };
    const slotWhere: Prisma.AppointmentSlotWhereInput = {
      startsAt: slotStartsAt,
      ...(query.doctorId
        ? { doctorSchedule: { doctorId: query.doctorId } }
        : {}),
    };
    const sessionWhere: Prisma.CareSessionWhereInput = {
      status:
        status === ReceptionAppointmentStatus.CHECKED_IN
          ? { in: [CareSessionStatus.CHECKED_IN, CareSessionStatus.WAITING] }
          : status === ReceptionAppointmentStatus.NO_SHOW
            ? CareSessionStatus.NO_SHOW
            : status === ReceptionAppointmentStatus.LATE ||
                status === ReceptionAppointmentStatus.WAITING_CHECKIN
              ? CareSessionStatus.SCHEDULED
              : { in: [...LISTED_SESSION_STATUSES] },
      appointmentSlot: slotWhere,
      ...(query.specialtyId ? { specialtyId: query.specialtyId } : {}),
    };
    const search = searchTerm?.trim();
    const searchIds = search
      ? await this.findSearchAppointmentIds(search, dateStart, dateEnd)
      : undefined;
    const where: Prisma.AppointmentWhereInput = {
      status: { not: AppointmentStatus.CANCELLED },
      careSessions: { some: sessionWhere },
      ...(search ? { id: { in: searchIds } } : {}),
    };
    const statsSessionWhere: Prisma.CareSessionWhereInput = {
      status: { in: [...LISTED_SESSION_STATUSES] },
      appointmentSlot: {
        startsAt: { gte: dateStart, lt: dateEnd },
      },
      ...(query.specialtyId ? { specialtyId: query.specialtyId } : {}),
    };
    const statsAppointmentWhere: Prisma.AppointmentWhereInput = {
      status: { not: AppointmentStatus.CANCELLED },
      careSessions: { some: statsSessionWhere },
    };
    const [
      appointments,
      total,
      statsTotal,
      statsWaitingCheckIn,
      statsLate,
      statsCheckedIn,
      statsNoShow,
    ] = await this.prisma.$transaction([
      this.prisma.appointment.findMany({
        where,
        include: {
          ...APPOINTMENT_INCLUDE,
          careSessions: {
            where: sessionWhere,
            orderBy: { appointmentSlot: { startsAt: 'asc' } },
            include: APPOINTMENT_INCLUDE.careSessions.include,
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.appointment.count({ where }),
      this.prisma.appointment.count({
        where: statsAppointmentWhere,
      }),
      this.prisma.appointment.count({
        where: {
          ...statsAppointmentWhere,
          careSessions: {
            some: {
              ...statsSessionWhere,
              status: CareSessionStatus.SCHEDULED,
              appointmentSlot: {
                startsAt: { gte: waitingStart, lt: dateEnd },
              },
            },
          },
        },
      }),
      this.prisma.appointment.count({
        where: {
          ...statsAppointmentWhere,
          careSessions: {
            some: {
              ...statsSessionWhere,
              status: CareSessionStatus.SCHEDULED,
              appointmentSlot: {
                startsAt: { gte: lateStart, lt: lateEnd },
              },
            },
          },
        },
      }),
      this.prisma.appointment.count({
        where: {
          ...statsAppointmentWhere,
          careSessions: {
            some: {
              ...statsSessionWhere,
              status: {
                in: [CareSessionStatus.CHECKED_IN, CareSessionStatus.WAITING],
              },
            },
          },
        },
      }),
      this.prisma.appointment.count({
        where: {
          ...statsAppointmentWhere,
          careSessions: {
            some: {
              ...statsSessionWhere,
              status: CareSessionStatus.NO_SHOW,
            },
          },
        },
      }),
    ]);
    return {
      items: appointments
        .map((appointment) => this.presentAppointment(appointment, now))
        .filter((appointment) =>
          status ? appointment.status === status : true,
        ),
      total,
      page: query.page,
      limit: pageSize,
      stats: {
        total: statsTotal,
        waitingCheckIn: statsWaitingCheckIn,
        upcoming: statsWaitingCheckIn,
        late: statsLate,
        checkedIn: statsCheckedIn,
        noShow: statsNoShow,
      },
      timeZone: 'Asia/Ho_Chi_Minh',
    };
  }

  private async findSearchAppointmentIds(
    search: string,
    dateStart: Date,
    dateEnd: Date,
  ): Promise<string[]> {
    const normalizedSearch = search
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/gi, 'd')
      .toLowerCase()
      .trim();
    const appointmentsTable = sqlTable(this.prisma.schemaName, 'appointments');
    const patientsTable = sqlTable(this.prisma.schemaName, 'patients');
    const careSessionsTable = sqlTable(this.prisma.schemaName, 'care_sessions');
    const slotsTable = sqlTable(this.prisma.schemaName, 'appointment_slots');
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT DISTINCT a.id
      FROM ${appointmentsTable} a
      INNER JOIN ${patientsTable} p ON p.id = a.patient_id
      INNER JOIN ${careSessionsTable} cs ON cs.appointment_id = a.id
      INNER JOIN ${slotsTable} s ON s.id = cs.appointment_slot_id
      WHERE s.starts_at >= ${dateStart}
        AND s.starts_at < ${dateEnd}
        AND translate(
          lower(concat_ws(' ', a.appointment_code, p.patient_code, p.full_name, p.phone, p.national_id)),
          ${ACCENTED_CHARACTERS},
          ${UNACCENTED_CHARACTERS}
        ) LIKE '%' || ${normalizedSearch} || '%'
      LIMIT 200
    `;
    return rows.map(({ id }) => id);
  }

  async getAppointment(id: string) {
    const now = getCurrentTime();
    await this.appointments.closeUnfinishedSessionsAtClinicClose(now);
    await this.expireMissedCheckInsForAppointment(id, now);
    const appointment = await this.findAppointment(id);
    return this.presentAppointment(appointment, now);
  }

  async checkIn(id: string, user: CurrentUserDto) {
    const maxAttempts = 3;
    let isExpiredCheckIn = false;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        await this.prisma.$transaction(
          async (tx) => {
            const appointment = await tx.appointment.findUnique({
              where: { id },
              include: {
                careSessions: {
                  orderBy: { appointmentSlot: { startsAt: 'asc' } },
                  include: { appointmentSlot: true },
                },
              },
            });
            if (!appointment)
              throw new NotFoundException('Appointment not found');
            if (appointment.status === AppointmentStatus.CANCELLED)
              throw new ConflictException('Appointment is cancelled');
            if (appointment.status === AppointmentStatus.PENDING_RESOLUTION)
              throw new ConflictException('Appointment is pending resolution');
            const session =
              appointment.careSessions.find(
                (item) => item.status === CareSessionStatus.SCHEDULED,
              ) ?? appointment.careSessions[0];
            if (!session)
              throw new ConflictException('Appointment session not found');
            if (
              session.status === CareSessionStatus.CHECKED_IN ||
              session.status === CareSessionStatus.WAITING
            )
              throw new ConflictException('Appointment is already checked in');
            if (session.status === CareSessionStatus.NO_SHOW)
              throw new ConflictException(
                'Lịch hẹn đã quá thời hạn check-in 15 phút và bị bỏ qua. Bệnh nhân cần đặt lịch khám mới.',
              );
            if (session.status !== CareSessionStatus.SCHEDULED)
              throw new ConflictException('Appointment cannot be checked in');
            const now = getCurrentTime();
            this.assertReceptionCheckInHours(now);
            if (isCheckInExpired(session.appointmentSlot.startsAt, now)) {
              // Persist NO_SHOW inside the committed transaction before throwing so the status update is not rolled back.
              await tx.careSession.update({
                where: { id: session.id },
                data: { status: CareSessionStatus.NO_SHOW },
              });
              isExpiredCheckIn = true;
              return;
            }
            if (
              clinicDateString(session.appointmentSlot.startsAt) !==
              clinicDateString(now)
            ) {
              throw new ConflictException(
                'Chỉ có thể check-in cho lịch khám trong ngày hôm nay.',
              );
            }
            await this.allocateQueue(
              tx,
              appointment.id,
              user.id,
              undefined,
              session.id,
            );
          },
          { isolationLevel: 'Serializable' },
        );
        break;
      } catch (error) {
        if (this.isSerializationError(error) && attempt < maxAttempts) {
          continue;
        }
        if (this.isUniqueConstraintError(error)) {
          throw new ConflictException(
            'Queue number is already in use. Please reload and try again.',
          );
        }
        if (this.isSerializationError(error)) {
          throw new ConflictException(
            'Check-in conflict. Please reload and try again.',
          );
        }
        throw error;
      }
    }
    if (isExpiredCheckIn) {
      throw new ConflictException(
        'Lịch hẹn đã quá thời hạn check-in 15 phút và bị bỏ qua. Bệnh nhân cần đặt lịch khám mới.',
      );
    }
    return this.getAppointment(id);
  }

  async queue(query: ReceptionQueueQueryDto) {
    const queueDate = clinicDate(query.date);
    const where: Prisma.CareSessionWhereInput = {
      specialtyId: query.specialtyId,
      queueDate,
      status: { in: [...QUEUE_SESSION_STATUSES] },
    };
    const allSessions = await this.prisma.careSession.findMany({
      where,
      include: {
        appointment: {
          select: {
            id: true,
            appointmentCode: true,
            reason: true,
            patient: {
              select: { patientCode: true, fullName: true, phone: true },
            },
          },
        },
        appointmentSlot: {
          include: {
            doctorSchedule: {
              include: {
                doctor: {
                  select: {
                    id: true,
                    academicTitle: true,
                    qualification: true,
                    user: { select: { fullName: true } },
                  },
                },
              },
            },
          },
        },
      },
      orderBy: [{ queueNumber: 'asc' }, { id: 'asc' }],
    });
    const sorted = [...allSessions].sort(compareQueueSessions);
    const total = sorted.length;
    const sessions = sorted.slice(
      (query.page - 1) * query.limit,
      query.page * query.limit,
    );
    return {
      items: sessions.map((session) => ({
        id: session.id,
        appointmentId: session.appointment.id,
        appointmentCode: session.appointment.appointmentCode,
        specialtyId: session.specialtyId,
        patientCode: session.appointment.patient.patientCode,
        patientName: session.appointment.patient.fullName,
        patientPhone: session.appointment.patient.phone,
        queueNumber: session.queueNumber,
        queueDisplayNumber: this.queueDisplayNumber(session.queueNumber),
        appointmentTime: timeText(session.appointmentSlot.startsAt),
        startsAt: session.appointmentSlot.startsAt,
        status: session.status,
        doctorName: session.appointmentSlot.doctorSchedule.doctor.user.fullName,
        doctorTitle: this.doctorTitle(
          session.appointmentSlot.doctorSchedule.doctor,
        ),
      })),
      total,
      page: query.page,
      limit: query.limit,
      timeZone: 'Asia/Ho_Chi_Minh',
    };
  }

  async ticket(id: string) {
    const appointment = await this.prisma.appointment.findFirst({
      where: {
        id,
        status: { not: AppointmentStatus.CANCELLED },
      },
      include: {
        patient: APPOINTMENT_INCLUDE.patient,
        careSessions: {
          orderBy: { appointmentSlot: { startsAt: 'asc' } },
          include: APPOINTMENT_INCLUDE.careSessions.include,
        },
      },
    });
    if (!appointment) throw new NotFoundException('Appointment not found');
    const session =
      appointment.careSessions.find(
        (item) =>
          item.queueNumber !== null &&
          item.status !== CareSessionStatus.CANCELLED &&
          item.status !== CareSessionStatus.NO_SHOW,
      ) ?? appointment.careSessions[0];
    if (!session) throw new NotFoundException('Appointment session not found');
    if (
      session.status === CareSessionStatus.SCHEDULED ||
      session.status === CareSessionStatus.NO_SHOW ||
      session.queueNumber === null
    ) {
      throw new ConflictException(
        'Lịch hẹn chưa được check-in nên chưa có phiếu thứ tự.',
      );
    }
    return {
      appointmentId: appointment.id,
      appointmentCode: appointment.appointmentCode,
      patient: appointment.patient,
      doctor: {
        id: session.appointmentSlot.doctorSchedule.doctor.id,
        name: session.appointmentSlot.doctorSchedule.doctor.user.fullName,
        title: this.doctorTitle(session.appointmentSlot.doctorSchedule.doctor),
      },
      specialty: session.specialty,
      room: session.specialty.roomCode,
      appointmentTime: timeText(session.appointmentSlot.startsAt),
      queueNumber: session.queueNumber,
      queueDisplayNumber: this.queueDisplayNumber(session.queueNumber),
      reason: appointment.reason,
    };
  }

  async searchPatients(query: string) {
    const term = query.trim();
    if (!term) return { items: [], total: 0 };
    const normalized = normalizePhone(term);
    const phoneTerms = Array.from(
      new Set(
        [
          term,
          typeof normalized === 'string' ? normalized : null,
          typeof normalized === 'string' && normalized.startsWith('+84')
            ? `0${normalized.slice(3)}`
            : null,
        ].filter((value): value is string => Boolean(value)),
      ),
    );
    const items = await this.prisma.patient.findMany({
      where: {
        OR: [
          { fullName: { contains: term, mode: 'insensitive' } },
          ...phoneTerms.map((phone) => ({ phone: { contains: phone } })),
          { patientCode: { contains: term, mode: 'insensitive' } },
          { nationalId: { contains: term } },
        ],
      },
      select: {
        id: true,
        patientCode: true,
        fullName: true,
        phone: true,
        dateOfBirth: true,
        gender: true,
        nationalId: true,
        address: true,
      },
      orderBy: { fullName: 'asc' },
      take: 20,
    });
    return { items, total: items.length };
  }

  async walkInSlots(query: ReceptionAppointmentsQueryDto) {
    const dateFrom = query.dateFrom ?? query.date ?? clinicDateString();
    const dateTo = query.dateTo ?? query.date ?? dateFrom;
    const result = await this.schedules.availability({
      dateFrom,
      dateTo,
      doctorId: query.doctorId,
      specialtyId: query.specialtyId,
      page: query.page,
      limit: query.limit,
      walkIn: true,
    } as Parameters<SchedulesService['availability']>[0]);
    return result;
  }

  async walkIn(input: WalkInDto, user: CurrentUserDto) {
    let appointmentId = '';
    const maxAttempts = 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        appointmentId = await this.prisma.$transaction(
          async (tx) => {
            const slot = await tx.appointmentSlot.findUnique({
              where: { id: input.appointmentSlotId },
              include: {
                careSessions: {
                  where: {
                    status: {
                      notIn: [
                        CareSessionStatus.CANCELLED,
                        CareSessionStatus.NO_SHOW,
                      ],
                    },
                  },
                  select: { id: true },
                },
                doctorSchedule: {
                  include: {
                    doctor: {
                      include: {
                        specialty: { select: { isActive: true, type: true } },
                        user: { select: { status: true, deletedAt: true } },
                      },
                    },
                  },
                },
              },
            });
            const now = getCurrentTime();
            if (
              !slot ||
              slot.isBlocked ||
              slot.endsAt <= now ||
              slot.doctorSchedule.status !== DoctorScheduleStatus.PUBLISHED ||
              !slot.doctorSchedule.doctor.isActive ||
              !slot.doctorSchedule.doctor.specialty.isActive ||
              slot.doctorSchedule.doctor.specialty.type === 'PARACLINICAL' ||
              slot.doctorSchedule.doctor.user.status !== UserStatus.ACTIVE ||
              slot.doctorSchedule.doctor.user.deletedAt !== null ||
              slot.doctorSchedule.doctor.id !== input.doctorId ||
              slot.doctorSchedule.doctor.specialtyId !== input.specialtyId ||
              slot.careSessions.length
            )
              throw new ConflictException(
                'Appointment slot is no longer available',
              );
            const conflictingLeave = await tx.leaveRequest.count({
              where: {
                doctorId: input.doctorId,
                status: { in: ['RESOLVING', 'APPROVED'] },
                startsAt: { lt: slot.endsAt },
                OR: [{ endsAt: null }, { endsAt: { gt: slot.startsAt } }],
              },
            });
            if (conflictingLeave > 0)
              throw new ConflictException(
                'Appointment slot is blocked by a leave request',
              );
            if (input.checkIn) {
              if (clinicDateString(slot.startsAt) !== clinicDateString(now)) {
                throw new ConflictException(
                  'Chỉ có thể check-in ngay cho lịch khám trong ngày hôm nay.',
                );
              }
              this.assertReceptionCheckInHours(now);
            }
            if (this.isAfterWalkInCutoff(slot.startsAt, now)) {
              throw new ConflictException(
                'Đã quá giờ chốt tiếp nhận trực tiếp cho ca khám này.',
              );
            }
            const patient = await this.resolvePatient(tx, input);
            await this.appointments.assertPatientDailyDoctorLimit(
              tx,
              patient.id,
              slot.doctorSchedule.doctorId,
              slot.startsAt,
              now,
            );
            const overlapping = await tx.careSession.count({
              where: {
                appointment: {
                  patientId: patient.id,
                  status: AppointmentStatus.CONFIRMED,
                },
                status: {
                  notIn: [
                    CareSessionStatus.CANCELLED,
                    CareSessionStatus.NO_SHOW,
                  ],
                },
                appointmentSlot: {
                  startsAt: { lt: slot.endsAt },
                  endsAt: { gt: slot.startsAt },
                },
              },
            });
            if (overlapping > 0) {
              throw new ConflictException(
                'Patient already has an overlapping appointment',
              );
            }
            const appointment = await tx.appointment.create({
              data: {
                appointmentCode: this.appointmentCode(),
                patientId: patient.id,
                bookingSource: AppointmentBookingSource.WALK_IN,
                status: AppointmentStatus.CONFIRMED,
                createdBy: user.id,
                reason: input.reason,
                careSessions: {
                  create: {
                    appointmentSlotId: slot.id,
                    specialtyId: input.specialtyId,
                    status: CareSessionStatus.SCHEDULED,
                  },
                },
              },
              select: { id: true },
            });
            if (input.checkIn) {
              await this.allocateQueue(
                tx,
                appointment.id,
                user.id,
                CareSessionPriorityType.WALK_IN,
              );
            }
            return appointment.id;
          },
          { isolationLevel: 'Serializable' },
        );
        break;
      } catch (error) {
        if (this.isSerializationOnlyError(error) && attempt < maxAttempts) {
          continue;
        }
        if (this.isUniqueConstraintError(error)) {
          throw new ConflictException(this.uniqueConstraintMessage(error));
        }
        if (this.isSerializationOnlyError(error)) {
          throw new ConflictException(
            'Queue number is already in use. Please reload and try again.',
          );
        }
        throw error;
      }
    }
    return this.getAppointment(appointmentId);
  }

  private async expireMissedCheckIns(
    now: Date,
    range: { gte: Date; lt: Date },
  ) {
    const cutoff = getExpiredCheckInCutoff(now);
    if (range.gte >= cutoff) return;
    await this.prisma.careSession.updateMany({
      where: {
        status: CareSessionStatus.SCHEDULED,
        appointment: { status: AppointmentStatus.CONFIRMED },
        appointmentSlot: {
          startsAt: {
            gte: range.gte,
            lt: range.lt < cutoff ? range.lt : cutoff,
          },
        },
      },
      data: { status: CareSessionStatus.NO_SHOW },
    });
  }

  private async expireMissedCheckInsForAppointment(
    appointmentId: string,
    now: Date,
  ) {
    await this.prisma.careSession.updateMany({
      where: {
        appointmentId,
        status: CareSessionStatus.SCHEDULED,
        appointment: { status: AppointmentStatus.CONFIRMED },
        appointmentSlot: {
          startsAt: { lt: getExpiredCheckInCutoff(now) },
        },
      },
      data: { status: CareSessionStatus.NO_SHOW },
    });
  }

  private async findAppointment(id: string): Promise<ReceptionAppointment> {
    const appointment = await this.prisma.appointment.findFirst({
      where: {
        id,
        status: { not: AppointmentStatus.CANCELLED },
        careSessions: {
          some: { status: { in: [...LISTED_SESSION_STATUSES] } },
        },
      },
      include: APPOINTMENT_INCLUDE,
    });
    if (!appointment) throw new NotFoundException('Appointment not found');
    return appointment;
  }

  private presentAppointment(appointment: ReceptionAppointment, now: Date) {
    const session = appointment.careSessions[0];
    if (!session) throw new NotFoundException('Appointment session not found');
    const doctor = session.appointmentSlot.doctorSchedule.doctor;
    const status = displayStatus(
      session.status,
      session.appointmentSlot.startsAt,
      now,
    );
    const isLate =
      status === ReceptionAppointmentStatus.LATE ||
      session.priorityType === CareSessionPriorityType.APPOINTMENT_LATE;
    const invoice = appointment.invoices[0];
    const totalAmount = invoice ? Number(invoice.totalAmount) : 0;
    const paidAmount = invoice
      ? invoice.transactions.reduce(
          (sum, transaction) => sum + Number(transaction.amount),
          0,
        )
      : 0;
    const paymentStatus = !invoice
      ? 'NO_INVOICE'
      : totalAmount > 0 && paidAmount >= totalAmount
        ? 'PAID'
        : paidAmount > 0
          ? 'PARTIALLY_PAID'
          : 'UNPAID';
    return {
      id: appointment.id,
      appointmentCode: appointment.appointmentCode,
      patientCode: appointment.patient.patientCode,
      patientName: appointment.patient.fullName,
      patientPhone: appointment.patient.phone,
      patientGender: appointment.patient.gender,
      patientBirthDate: appointment.patient.dateOfBirth,
      specialtyId: session.specialty.id,
      specialtyName: session.specialty.name,
      room: session.specialty.roomCode,
      doctorId: doctor.id,
      doctorName: doctor.user.fullName,
      doctorTitle: this.doctorTitle(doctor),
      time: timeText(session.appointmentSlot.startsAt),
      startsAt: session.appointmentSlot.startsAt,
      endsAt: session.appointmentSlot.endsAt,
      status,
      paymentStatus,
      queueNumber: session.queueNumber,
      queueDisplayNumber: this.queueDisplayNumber(session.queueNumber),
      checkedInAt: session.checkedInAt,
      reason: appointment.reason,
      isLate,
      isOnTime: !isLate && status !== ReceptionAppointmentStatus.NO_SHOW,
    };
  }

  private isAfterWalkInCutoff(slotStartsAt: Date, now: Date): boolean {
    if (clinicDateString(slotStartsAt) !== clinicDateString(now)) return false;
    const toClinicMinutes = (date: Date) => {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Ho_Chi_Minh',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).formatToParts(date);
      const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
      const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
      return hour * 60 + minute;
    };
    const slotMinutes = toClinicMinutes(slotStartsAt);
    const nowMinutes = toClinicMinutes(now);
    return slotMinutes < 12 * 60
      ? nowMinutes > 11 * 60 + 30
      : nowMinutes > 17 * 60 + 30;
  }

  private assertReceptionCheckInHours(now: Date): void {
    if (!isWithinReceptionCheckInHours(now)) {
      throw new ConflictException(
        'Chỉ được check-in từ 07:00 đến trước 18:00 (giờ Việt Nam).',
      );
    }
  }

  private async resolvePatient(tx: Prisma.TransactionClient, input: WalkInDto) {
    if (input.patientId) {
      const patient = await tx.patient.findUnique({
        where: { id: input.patientId },
      });
      if (!patient) throw new NotFoundException('Patient not found');
      return patient;
    }
    const normalizedPhone = normalizePhone(input.phone);
    const phone =
      typeof normalizedPhone === 'string' ? normalizedPhone : input.phone;
    const phoneCandidates = Array.from(
      new Set(
        [
          phone,
          typeof phone === 'string' && phone.startsWith('+84')
            ? `0${phone.slice(3)}`
            : null,
        ].filter((value): value is string => Boolean(value)),
      ),
    );
    const existing = await tx.patient.findFirst({
      where: { phone: { in: phoneCandidates } },
    });
    if (existing) {
      throw new ConflictException(
        `Số điện thoại đã thuộc hồ sơ bệnh nhân ${existing.fullName} (${existing.patientCode}). Vui lòng chọn hồ sơ có sẵn ở Bước 1.`,
      );
    }
    const role = await tx.role.findUnique({
      where: { name: RoleEnum.PATIENT },
    });
    if (!role || role.status !== RoleStatusEnum.ACTIVE || role.deletedAt)
      throw new ConflictException('Patient role is unavailable');
    const birthDate = clinicDate(`${input.birthYear}-01-01`);
    const user = await tx.user.create({
      data: {
        fullName: input.fullName!,
        phone,
        status: UserStatus.ACTIVE,
        roleId: role.id,
        patient: {
          create: {
            patientCode: `MC-${randomBytes(8).toString('hex').toUpperCase()}`,
            fullName: input.fullName!,
            phone,
            dateOfBirth: birthDate,
            gender: input.gender as PatientGender,
            nationalId: input.nationalId,
            address: input.address,
          },
        },
      },
      include: { patient: true },
    });
    if (!user.patient)
      throw new ConflictException('Patient profile was not created');
    return user.patient;
  }

  private async allocateQueue(
    tx: Prisma.TransactionClient,
    appointmentId: string,
    userId: string,
    priorityType?: CareSessionPriorityType,
    careSessionId?: string,
  ) {
    const session = careSessionId
      ? await tx.careSession.findUnique({
          where: { id: careSessionId },
          include: {
            appointmentSlot: true,
            appointment: { select: { bookingSource: true } },
          },
        })
      : await tx.careSession.findFirst({
          where: { appointmentId },
          orderBy: { appointmentSlot: { startsAt: 'asc' } },
          include: {
            appointmentSlot: true,
            appointment: { select: { bookingSource: true } },
          },
        });
    if (!session) throw new NotFoundException('Appointment session not found');
    const now = getCurrentTime();
    const queueDate = clinicDate();
    const queueKey = `${session.specialtyId}:${clinicDateString(queueDate)}`;
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('RECEPTION_QUEUE'), hashtext(${queueKey}))::text`;
    const maximum = await tx.careSession.aggregate({
      where: {
        specialtyId: session.specialtyId,
        queueDate,
        queueNumber: { not: null },
      },
      _max: { queueNumber: true },
    });
    const queueNumber = (maximum._max.queueNumber ?? 0) + 1;
    await tx.careSession.update({
      where: { id: session.id },
      data: {
        status: CareSessionStatus.CHECKED_IN,
        checkedInAt: now,
        checkedInBy: userId,
        queueDate,
        queueNumber,
        queuePosition: queueNumber,
        priorityType:
          priorityType ??
          (session.appointment?.bookingSource ===
          AppointmentBookingSource.WALK_IN
            ? CareSessionPriorityType.WALK_IN
            : session.appointmentSlot.startsAt < now
              ? CareSessionPriorityType.APPOINTMENT_LATE
              : CareSessionPriorityType.APPOINTMENT_ON_TIME),
      },
    });
  }

  private doctorTitle(doctor: {
    academicTitle: string | null;
    qualification: string | null;
  }) {
    return [doctor.academicTitle, doctor.qualification]
      .filter(Boolean)
      .join(' ');
  }

  private queueDisplayNumber(queueNumber: number | null) {
    return queueNumber === null
      ? null
      : `A-${String(queueNumber).padStart(3, '0')}`;
  }

  private appointmentCode() {
    return `MDC-${getCurrentTime()
      .getTime()
      .toString(36)
      .toUpperCase()}-${randomBytes(2).toString('hex').toUpperCase()}`;
  }

  private isUniqueConstraintError(error: unknown) {
    return (
      error instanceof Error &&
      'code' in error &&
      (error as { code?: string }).code === 'P2002'
    );
  }

  private uniqueConstraintMessage(error: unknown): string {
    const meta = (error as { meta?: { target?: unknown } })?.meta;
    const target = Array.isArray(meta?.target)
      ? meta.target.join(',')
      : typeof meta?.target === 'string'
        ? meta.target
        : '';
    if (/phone|national_id|nationalId|email/i.test(target)) {
      return 'Thông tin bệnh nhân (SĐT/CCCD) đã tồn tại trong hệ thống.';
    }
    return 'Appointment slot is no longer available';
  }

  private isSerializationOnlyError(error: unknown) {
    return (
      error instanceof Error &&
      'code' in error &&
      (error as { code?: string }).code === 'P2034'
    );
  }

  private isSerializationError(error: unknown) {
    return (
      error instanceof Error &&
      'code' in error &&
      ((error as { code?: string }).code === 'P2034' ||
        (error as { code?: string }).code === 'P2002')
    );
  }
}
