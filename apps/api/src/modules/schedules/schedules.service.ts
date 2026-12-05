import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AuditLogResult,
  AppointmentStatus,
  CareSessionStatus,
  DoctorScheduleStatus,
  LeaveRequestPriority,
  LeaveRequestStatus,
  LeaveRequestType,
  ScheduleExceptionResolution,
  ScheduleExceptionStatus,
  ScheduleReassignmentStatus,
  StaffType,
  StaffWorkScheduleStatus,
  UserStatus,
  UserRole,
} from '../../generated/prisma/enums';
import type { Prisma } from '../../generated/prisma/client';
import { getCurrentTime } from '../../common/utils/e2e-clock';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import type { CurrentUserDto } from '../users/dto/responses/current-user.dto';
import {
  CRITICAL_CARE_SESSION_STATUSES,
  MIN_PLANNED_LEAVE_NOTICE_HOURS,
  WORKING_DAYS_PER_WEEK,
} from './constants/schedules.constant';
import type { ApproveLeaveRequestDto } from './dto/admin/approve-leave-request.dto';
import type { CreateWorkScheduleDto } from './dto/admin/create-work-schedule.dto';
import type { CreateWorkSchedulesDto } from './dto/admin/create-work-schedules.dto';
import type { ConfirmReassignmentDto } from './dto/admin/confirm-reassignment.dto';
import type { RejectLeaveRequestDto } from './dto/admin/reject-leave-request.dto';
import type { WorkScheduleQueryDto } from './dto/admin/work-schedule-query.dto';
import type { LeaveRequestQueryDto } from './dto/admin/leave-request-query.dto';
import type { CreateLeaveRequestDto } from './dto/staff/create-leave-request.dto';
import type { LeaveImpactQueryDto } from './dto/staff/leave-impact-query.dto';
import type { WorkScheduleMatrixQueryDto } from './dto/staff/work-schedule-matrix-query.dto';
import type { ProposeScheduleExceptionDto } from './dto/admin/propose-schedule-exception.dto';
import type { RespondScheduleExceptionDto } from './dto/patient/respond-schedule-exception.dto';
import { SchedulesRepository } from './schedules.repository';
import { NotificationsService } from '../notifications/notifications.service';
import type { AvailabilityQueryDto } from './dto/availability-query.dto';

function clinicDateStart(value: string): Date {
  const date = new Date(`${value}T00:00:00+07:00`);
  if (
    !Number.isFinite(date.getTime()) ||
    new Date(date.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10) !==
      value
  ) {
    throw new BadRequestException('Ngày tra cứu không hợp lệ.');
  }
  return date;
}

@Injectable()
export class SchedulesService {
  constructor(
    private readonly repository: SchedulesRepository,
    private readonly auditLogs: AuditLogsService,
    private readonly notifications: NotificationsService,
  ) {}

  async availability(query: AvailabilityQueryDto) {
    const from = clinicDateStart(query.dateFrom);
    const until = new Date(
      clinicDateStart(query.dateTo).getTime() + 24 * 60 * 60 * 1000,
    );
    if (until <= from || until.getTime() - from.getTime() > 31 * 86400000) {
      throw new BadRequestException('Khoảng tra cứu phải từ 1 đến 31 ngày.');
    }

    const todayStart = clinicDateStart(this.clinicDateString(getCurrentTime()));
    const maxAutoUntil = new Date(todayStart.getTime() + 31 * 86400000);
    const autoFrom = from > todayStart ? from : todayStart;
    const autoUntil = until < maxAutoUntil ? until : maxAutoUntil;
    if (autoUntil > autoFrom) {
      await this.ensureDefaultDoctorSlots(
        autoFrom,
        autoUntil,
        query.doctorId,
        query.specialtyId,
      );
    }

    const now = getCurrentTime();
    const timeRanges: Record<string, [number, number]> = {
      MORNING: [0, 12],
      AFTERNOON: [12, 18],
      EVENING: [18, 24],
    };
    const [startHour, endHour] = query.timePeriod
      ? timeRanges[query.timePeriod]
      : [0, 24];
    const result = await this.repository.findAvailability({
      from,
      until,
      now,
      startHour,
      endHour,
      walkIn: (query as AvailabilityQueryDto & { walkIn?: boolean }).walkIn,
      query,
    });

    return {
      ...result,
      page: query.page,
      limit: query.limit,
      timeZone: 'Asia/Ho_Chi_Minh',
      checkedAt: now.toISOString(),
    };
  }

  private clinicDateString(value: Date) {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(value);
    const year = parts.find((part) => part.type === 'year')?.value;
    const month = parts.find((part) => part.type === 'month')?.value;
    const day = parts.find((part) => part.type === 'day')?.value;
    if (!year || !month || !day)
      throw new Error('Unable to format clinic-local date');
    return `${year}-${month}-${day}`;
  }

  private clinicDateTime(date: Date, time: string) {
    return new Date(`${this.clinicDateString(date)}T${time}:00+07:00`);
  }

  private clinicTimeString(value: Date) {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(value);
    const hour = parts.find((part) => part.type === 'hour')?.value ?? '00';
    const minute = parts.find((part) => part.type === 'minute')?.value ?? '00';
    const second = parts.find((part) => part.type === 'second')?.value ?? '00';
    return `${hour}:${minute}:${second}`;
  }

  private parseEffectiveDate(value: string, field: string): Date {
    const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
    if (isDateOnly) clinicDateStart(value.trim());
    const date = isDateOnly
      ? value.trim()
      : this.clinicDateString(this.parseDate(value, field));
    return new Date(`${date}T00:00:00.000Z`);
  }

  private async ensureDefaultDoctorSlots(
    from: Date,
    until: Date,
    doctorId?: string,
    specialtyId?: string,
  ) {
    const doctors = await this.repository.findActiveDoctors(
      doctorId,
      specialtyId,
    );
    const now = getCurrentTime();
    for (const doctor of doctors) {
      for (
        let day = new Date(from);
        day < until;
        day = new Date(day.getTime() + 86400000)
      ) {
        await this.repository.transaction(async (client) => {
          await this.repository.lockDoctorScheduleMaterialization(
            client,
            doctor.id,
            day,
          );
          for (const [shiftStart, shiftEnd] of [
            ['08:00', '12:00'],
            ['13:00', '18:00'],
          ]) {
            const startsAt = this.clinicDateTime(day, shiftStart);
            const endsAt = this.clinicDateTime(day, shiftEnd);
            if (endsAt <= now) continue;
            let schedule = await this.repository.findDoctorSchedule(
              client,
              doctor.id,
              startsAt,
              endsAt,
            );
            if (schedule && schedule.status !== DoctorScheduleStatus.PUBLISHED)
              continue;
            if (
              await this.repository.isSlotBlockedByLeave(
                doctor.id,
                startsAt,
                endsAt,
                client,
              )
            )
              continue;
            if (!schedule) {
              schedule = await this.repository.createDoctorSchedule(client, {
                doctorId: doctor.id,
                startsAt,
                endsAt,
                scheduleType: 'REGULAR',
                status: 'PUBLISHED',
                slotDurationMinutes: 30,
                createdBy: doctor.userId,
                publishedAt: now,
              });
            }
            const existingSlots = await this.repository.findDoctorSlotStarts(
              client,
              doctor.id,
              startsAt,
              endsAt,
            );
            const slots: Prisma.AppointmentSlotCreateManyInput[] = [];
            for (
              let slotStart = new Date(startsAt);
              slotStart.getTime() + 30 * 60000 <= endsAt.getTime();
              slotStart = new Date(slotStart.getTime() + 30 * 60000)
            ) {
              const slotEnd = new Date(slotStart.getTime() + 30 * 60000);
              if (
                slotEnd <= now ||
                existingSlots.some(
                  (slot) => slot.startsAt < slotEnd && slot.endsAt > slotStart,
                )
              )
                continue;
              slots.push({
                doctorScheduleId: schedule.id,
                startsAt: slotStart,
                endsAt: slotEnd,
              });
            }
            if (slots.length)
              await this.repository.createAppointmentSlots(client, slots);
          }
        });
      }
    }
  }

  private async recordAudit(
    client: Prisma.TransactionClient,
    actor: CurrentUserDto,
    actionCode: string,
    targetType: string,
    targetId: string,
    after: Record<string, string | number | boolean | null>,
  ) {
    const role = Object.values(UserRole).find(
      (candidate) => candidate === actor.role,
    );
    if (!role) throw new Error('Authenticated user has an unsupported role');

    await this.auditLogs.record(
      {
        actor: { type: 'USER', id: actor.id, name: actor.name, role },
        actionCode,
        module: 'SCHEDULES',
        targetType,
        targetId,
        result: AuditLogResult.SUCCESS,
        after,
      },
      client,
    );
    if (targetType === 'LEAVE_REQUEST') {
      const request = await client.leaveRequest.findUnique({
        where: { id: targetId },
        select: { staffUserId: true },
      });
      if (request && request.staffUserId !== actor.id) {
        await this.notifications.create(
          client,
          request.staffUserId,
          actionCode,
          'Yêu cầu nghỉ/vắng đã được cập nhật',
          'Mở lịch làm việc để xem kết quả xử lý.',
          targetType,
          targetId,
        );
      } else {
        await this.notifications.createForRole(
          client,
          UserRole.ADMIN,
          actionCode,
          'Có yêu cầu nghỉ/vắng cần xử lý',
          'Mở mục phê duyệt lịch để xem chi tiết.',
          targetType,
          targetId,
        );
      }
    } else if (targetType === 'SCHEDULE_EXCEPTION') {
      const exception = await client.scheduleException.findUnique({
        where: { id: targetId },
        select: {
          careSession: {
            select: {
              appointment: {
                select: { patient: { select: { userId: true } } },
              },
            },
          },
        },
      });
      if (actor.role === UserRole.PATIENT) {
        await this.notifications.createForRole(
          client,
          UserRole.ADMIN,
          actionCode,
          'Bệnh nhân đã phản hồi phương án lịch khám',
          'Mở mục ngoại lệ để xem phản hồi.',
          targetType,
          targetId,
        );
      } else if (exception) {
        await this.notifications.create(
          client,
          exception.careSession.appointment.patient.userId,
          actionCode,
          'Lịch khám của bạn có thay đổi',
          'Mở lịch hẹn để xem và phản hồi phương án.',
          targetType,
          targetId,
        );
      }
    }
  }

  async createWorkSchedule(
    input: CreateWorkScheduleDto,
    admin: CurrentUserDto,
  ) {
    this.assertWeekday(input.dayOfWeek);
    const startsAt = this.parseDate(input.startsAt, 'startsAt');
    const endsAt = this.parseDate(input.endsAt, 'endsAt');
    const effectiveFrom = this.parseEffectiveDate(
      input.effectiveFrom,
      'effectiveFrom',
    );
    const effectiveTo = input.effectiveTo
      ? this.parseEffectiveDate(input.effectiveTo, 'effectiveTo')
      : null;
    if (endsAt <= startsAt)
      throw new BadRequestException('Invalid schedule range');
    if (effectiveTo && effectiveTo < effectiveFrom)
      throw new BadRequestException('Invalid effective date range');
    if (input.staffType === StaffType.DOCTOR && !input.slotDurationMinutes)
      throw new BadRequestException(
        'slotDurationMinutes is required for doctors',
      );
    if (
      input.staffType === StaffType.DOCTOR &&
      input.slotDurationMinutes !== 30
    )
      throw new BadRequestException('slotDurationMinutes must be 30');
    if (input.staffType === StaffType.RECEPTIONIST && input.slotDurationMinutes)
      throw new BadRequestException(
        'Receptionist schedules cannot create appointment slots',
      );

    const staff = await this.repository.findStaffUser(input.staffUserId);
    if (!staff || staff.status !== UserStatus.ACTIVE || staff.deletedAt)
      throw new NotFoundException('Staff account not found or inactive');
    if (staff.role?.name !== input.staffType)
      throw new BadRequestException('Staff type does not match account role');

    return this.repository.transaction((client) =>
      this.createWorkScheduleInTransaction(
        client,
        input,
        admin,
        staff,
        startsAt,
        endsAt,
        effectiveFrom,
        effectiveTo,
      ),
    );
  }

  private async createWorkScheduleInTransaction(
    client: Prisma.TransactionClient,
    input: CreateWorkScheduleDto,
    admin: CurrentUserDto,
    staff: NonNullable<
      Awaited<ReturnType<SchedulesRepository['findStaffUser']>>
    >,
    startsAt: Date,
    endsAt: Date,
    effectiveFrom: Date,
    effectiveTo: Date | null,
  ) {
    await this.repository.lockStaffWorkScheduleCreation?.(
      client,
      input.staffUserId,
    );
    const candidates = await this.repository.findOverlappingWorkSchedules(
      input.staffUserId,
      input.dayOfWeek,
      effectiveFrom,
      effectiveTo,
      client,
    );
    const newStart = this.clinicTimeString(startsAt);
    const newEnd = this.clinicTimeString(endsAt);
    const overlap = candidates.filter(
      (existing) =>
        this.clinicTimeString(existing.startsAt) < newEnd &&
        this.clinicTimeString(existing.endsAt) > newStart,
    );
    if (overlap.length)
      throw new ConflictException(
        'Schedule overlaps an existing work schedule',
      );

    const created = await this.repository.createWorkSchedule(
      {
        staffUserId: input.staffUserId,
        staffType: input.staffType,
        startsAt,
        endsAt,
        dayOfWeek: input.dayOfWeek,
        effectiveFrom,
        effectiveTo,
        isRecurring: true,
        scheduleType: input.scheduleType ?? 'REGULAR',
        slotDurationMinutes: input.slotDurationMinutes,
        status: StaffWorkScheduleStatus.PUBLISHED,
        createdBy: admin.id,
        publishedAt: getCurrentTime(),
      },
      client,
    );
    const scheduleWithStaff = {
      ...created,
      staffUser: staff,
    } as Awaited<ReturnType<SchedulesService['getWorkSchedule']>>;
    if (
      scheduleWithStaff.staffType === StaffType.DOCTOR &&
      scheduleWithStaff.staffUser.doctor &&
      scheduleWithStaff.slotDurationMinutes
    ) {
      await this.materializeDoctorSchedules(
        client,
        scheduleWithStaff,
        admin.id,
      );
    }
    return this.repository.findWorkSchedule(created.id, client);
  }

  async createWorkSchedules(
    input: CreateWorkSchedulesDto,
    admin: CurrentUserDto,
  ) {
    return this.repository.transaction(async (client) => {
      const created = [];
      for (const item of input.schedules) {
        const startsAt = this.parseDate(item.startsAt, 'startsAt');
        const endsAt = this.parseDate(item.endsAt, 'endsAt');
        if (endsAt <= startsAt)
          throw new BadRequestException('endsAt must be after startsAt');
        const effectiveFrom = this.parseEffectiveDate(
          item.effectiveFrom,
          'effectiveFrom',
        );
        const effectiveTo = item.effectiveTo
          ? this.parseEffectiveDate(item.effectiveTo, 'effectiveTo')
          : null;
        if (effectiveTo && effectiveTo < effectiveFrom)
          throw new BadRequestException(
            'effectiveTo cannot be before effectiveFrom',
          );
        if (item.staffType === StaffType.DOCTOR && !item.slotDurationMinutes)
          throw new BadRequestException(
            'slotDurationMinutes is required for doctors',
          );
        if (
          item.staffType === StaffType.DOCTOR &&
          item.slotDurationMinutes !== 30
        )
          throw new BadRequestException('slotDurationMinutes must be 30');
        if (
          item.staffType === StaffType.RECEPTIONIST &&
          item.slotDurationMinutes
        )
          throw new BadRequestException(
            'Receptionist schedules cannot create appointment slots',
          );

        const staff = await this.repository.findStaffUser(item.staffUserId);
        if (!staff || staff.status !== UserStatus.ACTIVE || staff.deletedAt)
          throw new NotFoundException('Staff account not found or inactive');
        if (staff.role?.name !== item.staffType)
          throw new BadRequestException(
            'Staff type does not match account role',
          );

        created.push(
          await this.createWorkScheduleInTransaction(
            client,
            item,
            admin,
            staff,
            startsAt,
            endsAt,
            effectiveFrom,
            effectiveTo,
          ),
        );
      }
      return created;
    });
  }

  listWorkSchedules(query: WorkScheduleQueryDto) {
    const from = this.parseEffectiveDate(query.from, 'from');
    const to = this.parseEffectiveDate(query.to, 'to');
    if (to < from) throw new BadRequestException('Invalid date range');
    return this.repository.findWorkSchedules({
      ...(query.staffType ? { staffType: query.staffType } : {}),
      ...(query.staffUserId ? { staffUserId: query.staffUserId } : {}),
      effectiveFrom: { lte: to },
      OR: [{ effectiveTo: null }, { effectiveTo: { gte: from } }],
    });
  }

  async getWorkScheduleMatrix(
    query: Pick<
      WorkScheduleQueryDto,
      'from' | 'to' | 'staffType' | 'staffUserId'
    >,
    staffUserId: string | undefined = query.staffUserId,
  ) {
    const startDate = clinicDateStart(query.from.slice(0, 10));
    const lastDate = clinicDateStart(query.to.slice(0, 10));
    const until = new Date(lastDate.getTime() + 86400000);
    if (
      until <= startDate ||
      until.getTime() - startDate.getTime() > 31 * 86400000
    )
      throw new BadRequestException('Khoảng xem lịch phải từ 1 đến 31 ngày.');

    const staff = await this.repository.findActiveClinicStaff(staffUserId);
    const users = staff.filter(
      (item) =>
        item.role && (!query.staffType || item.role.name === query.staffType),
    );
    const leaves = await this.repository.findApprovedLeaveRequests(
      users.map((item) => item.id),
      users.flatMap((item) => (item.doctor ? [item.doctor.id] : [])),
      startDate,
      until,
    );
    const schedules = await this.repository.findWorkSchedules({
      ...(staffUserId
        ? { staffUserId }
        : { staffUserId: { in: users.map((item) => item.id) } }),
      status: StaffWorkScheduleStatus.PUBLISHED,
      effectiveFrom: { lte: this.parseEffectiveDate(query.to, 'to') },
      OR: [
        { effectiveTo: null },
        { effectiveTo: { gte: this.parseEffectiveDate(query.from, 'from') } },
      ],
    });
    const doctorSchedules = await this.repository.findDoctorSchedulesForMatrix(
      users.flatMap((item) => (item.doctor ? [item.doctor.id] : [])),
      startDate,
      until,
    );
    const doctorScheduleStatuses = new Map(
      doctorSchedules.map((schedule) => [
        `${schedule.doctorId}:${schedule.startsAt.toISOString()}:${schedule.endsAt.toISOString()}`,
        schedule.status,
      ]),
    );
    const bookedSlots = await this.repository.findBookedAppointmentSlots(
      users.flatMap((item) => (item.doctor ? [item.doctor.id] : [])),
      startDate,
      until,
    );
    const bookedSlotsByDoctor = new Map<string, typeof bookedSlots>();
    for (const slot of bookedSlots) {
      const doctorId = slot.doctorSchedule.doctorId;
      const doctorSlots = bookedSlotsByDoctor.get(doctorId) ?? [];
      doctorSlots.push(slot);
      bookedSlotsByDoctor.set(doctorId, doctorSlots);
    }
    const dates: string[] = [];
    for (
      let date = new Date(startDate);
      date < until;
      date = new Date(date.getTime() + 86400000)
    ) {
      dates.push(this.clinicDateString(date));
    }

    return {
      dates,
      staff: users.map((staffMember) => ({
        userId: staffMember.id,
        staffType: staffMember.role?.name,
        fullName: staffMember.fullName,
        staffCode:
          staffMember.doctor?.doctorCode ??
          staffMember.id.slice(0, 8).toUpperCase(),
        specialtyName: staffMember.doctor?.specialty.name ?? 'Lễ tân',
        shifts: dates.flatMap((date) =>
          (staffMember.doctor
            ? staffMember.doctor.isActive === false ||
              staffMember.doctor.specialty.isActive === false
              ? []
              : [
                  {
                    startsAt: this.clinicDateTime(
                      clinicDateStart(date),
                      '08:00',
                    ),
                    endsAt: this.clinicDateTime(clinicDateStart(date), '12:00'),
                  },
                  {
                    startsAt: this.clinicDateTime(
                      clinicDateStart(date),
                      '13:00',
                    ),
                    endsAt: this.clinicDateTime(clinicDateStart(date), '18:00'),
                  },
                ]
            : schedules.filter(
                (schedule) =>
                  schedule.staffUserId === staffMember.id &&
                  schedule.dayOfWeek === this.clinicDayOfWeek(date) &&
                  schedule.effectiveFrom <= new Date(`${date}T00:00:00.000Z`) &&
                  (!schedule.effectiveTo ||
                    schedule.effectiveTo >= new Date(`${date}T00:00:00.000Z`)),
              )
          ).flatMap((schedule) => {
            const startsAt = this.clinicDateTimeFromTime(
              date,
              schedule.startsAt,
            );
            const endsAt = this.clinicDateTimeFromTime(date, schedule.endsAt);
            const scheduleStatus = staffMember.doctor
              ? doctorScheduleStatuses.get(
                  `${staffMember.doctor.id}:${startsAt.toISOString()}:${endsAt.toISOString()}`,
                )
              : undefined;
            if (
              scheduleStatus === DoctorScheduleStatus.CANCELLED ||
              scheduleStatus === DoctorScheduleStatus.DRAFT
            )
              return [];
            const hasApprovedLeave = leaves.some(
              (leaveRequest) =>
                (leaveRequest.staffUserId === staffMember.id ||
                  (staffMember.doctor &&
                    leaveRequest.doctorId === staffMember.doctor.id)) &&
                leaveRequest.startsAt < endsAt &&
                (!leaveRequest.endsAt || leaveRequest.endsAt > startsAt),
            );
            const slotCapacity = staffMember.doctor
              ? Math.floor((endsAt.getTime() - startsAt.getTime()) / 1_800_000)
              : 0;
            const slotCount = staffMember.doctor
              ? Math.min(
                  (bookedSlotsByDoctor.get(staffMember.doctor.id) ?? []).filter(
                    (slot) =>
                      slot.startsAt >= startsAt &&
                      slot.startsAt < endsAt &&
                      slot.endsAt <= endsAt,
                  ).length,
                  slotCapacity,
                )
              : 0;
            return [
              {
                date,
                key: startsAt.getUTCHours() < 6 ? 'MORNING' : 'AFTERNOON',
                startsAt: startsAt.toISOString(),
                endsAt: endsAt.toISOString(),
                status:
                  hasApprovedLeave ||
                  scheduleStatus === DoctorScheduleStatus.ABSENT
                    ? 'ABSENT'
                    : 'PUBLISHED',
                slotCount,
                slotCapacity,
              },
            ];
          }),
        ),
      })),
    };
  }

  private clinicDayOfWeek(value: string) {
    const day = new Date(`${value}T12:00:00Z`).getUTCDay();
    return day === 0 ? 7 : day;
  }

  private clinicDateTimeFromTime(date: string, value: Date) {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(value);
    const hour = parts.find((part) => part.type === 'hour')?.value;
    const minute = parts.find((part) => part.type === 'minute')?.value;
    if (!hour || !minute) throw new Error('Unable to format schedule time');
    return new Date(`${date}T${hour}:${minute}:00+07:00`);
  }

  getOwnWorkScheduleMatrix(
    query: WorkScheduleMatrixQueryDto,
    user: CurrentUserDto,
  ) {
    return this.getWorkScheduleMatrix(query, user.id);
  }

  async getWorkSchedule(id: string) {
    const schedule = await this.repository.findWorkSchedule(id);
    if (!schedule) throw new NotFoundException('Work schedule not found');
    return schedule;
  }

  async publishWorkSchedule(id: string, admin?: CurrentUserDto) {
    const schedule = await this.getWorkSchedule(id);
    if (schedule.status === StaffWorkScheduleStatus.CANCELLED)
      throw new ConflictException('Cancelled schedule cannot be published');
    return this.repository.transaction(async (client) => {
      const published = await client.staffWorkSchedule.update({
        where: { id },
        data: {
          status: StaffWorkScheduleStatus.PUBLISHED,
          publishedAt: getCurrentTime(),
        },
      });
      if (
        schedule.staffType === StaffType.DOCTOR &&
        schedule.staffUser.doctor &&
        schedule.slotDurationMinutes
      ) {
        await this.materializeDoctorSchedules(
          client,
          schedule,
          admin?.id ?? schedule.createdBy,
        );
      }
      return published;
    });
  }

  private async materializeDoctorSchedules(
    client: import('../../generated/prisma/client').Prisma.TransactionClient,
    schedule: Awaited<ReturnType<SchedulesService['getWorkSchedule']>>,
    createdBy: string,
  ) {
    const doctorId = schedule.staffUser.doctor!.id;
    const slotDurationMinutes = schedule.slotDurationMinutes;
    if (!slotDurationMinutes) return;
    const startDate = clinicDateStart(
      this.clinicDateString(
        schedule.effectiveFrom > getCurrentTime()
          ? schedule.effectiveFrom
          : getCurrentTime(),
      ),
    );
    const configuredEnd = schedule.effectiveTo
      ? clinicDateStart(this.clinicDateString(schedule.effectiveTo))
      : new Date(startDate.getTime() + 90 * 86400000);
    const endDate = configuredEnd < startDate ? startDate : configuredEnd;
    const shiftStartTime = this.clinicTimeString(schedule.startsAt);
    const shiftEndTime = this.clinicTimeString(schedule.endsAt);

    for (
      let date = new Date(startDate);
      date <= endDate;
      date = new Date(date.getTime() + 86400000)
    ) {
      const dateStr = this.clinicDateString(date);
      if (this.clinicDayOfWeek(dateStr) !== schedule.dayOfWeek) continue;

      const startsAt = new Date(`${dateStr}T${shiftStartTime}+07:00`);
      const endsAt = new Date(`${dateStr}T${shiftEndTime}+07:00`);
      if (endsAt <= getCurrentTime()) continue;

      await this.repository.lockDoctorScheduleMaterialization(
        client,
        doctorId,
        date,
      );
      const existing = await this.repository.findDoctorSchedule(
        client,
        doctorId,
        startsAt,
        endsAt,
      );
      if (existing) continue;

      const doctorSchedule = await this.repository.createDoctorSchedule(
        client,
        {
          doctorId,
          startsAt,
          endsAt,
          scheduleType: schedule.scheduleType,
          status: 'PUBLISHED',
          slotDurationMinutes,
          createdBy,
          publishedAt: getCurrentTime(),
        },
      );
      const slots: import('../../generated/prisma/client').Prisma.AppointmentSlotCreateManyInput[] =
        [];
      for (
        let slotStart = new Date(startsAt);
        slotStart.getTime() + slotDurationMinutes * 60_000 <= endsAt.getTime();
        slotStart = new Date(slotStart.getTime() + slotDurationMinutes * 60_000)
      ) {
        const slotEnd = new Date(
          slotStart.getTime() + slotDurationMinutes * 60_000,
        );
        slots.push({
          doctorScheduleId: doctorSchedule.id,
          startsAt: slotStart,
          endsAt: slotEnd,
        });
      }
      await this.repository.createAppointmentSlots(client, slots);
    }
  }

  async cancelWorkSchedule(id: string) {
    return this.repository.transaction(async (client) => {
      const schedule = await this.repository.findWorkSchedule(id, client);
      if (!schedule) throw new NotFoundException('Work schedule not found');
      if (schedule.status === StaffWorkScheduleStatus.CANCELLED) {
        return schedule;
      }
      if (
        schedule.staffType === StaffType.DOCTOR &&
        schedule.staffUser.doctor
      ) {
        const shiftStartTime = this.clinicTimeString(schedule.startsAt);
        const shiftEndTime = this.clinicTimeString(schedule.endsAt);
        const fromStart = clinicDateStart(
          this.clinicDateString(schedule.effectiveFrom),
        );
        const toEnd = schedule.effectiveTo
          ? new Date(
              clinicDateStart(
                this.clinicDateString(schedule.effectiveTo),
              ).getTime() + 86400000,
            )
          : undefined;
        const doctorSchedules = await client.doctorSchedule.findMany({
          where: {
            doctorId: schedule.staffUser.doctor.id,
            status: { not: DoctorScheduleStatus.CANCELLED },
            startsAt: {
              gte: fromStart,
              ...(toEnd ? { lt: toEnd } : {}),
            },
          },
          include: {
            slots: {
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
              },
            },
          },
        });
        const matchingSchedules = doctorSchedules.filter((ds) => {
          const dateStr = this.clinicDateString(ds.startsAt);
          return (
            this.clinicDayOfWeek(dateStr) === schedule.dayOfWeek &&
            this.clinicTimeString(ds.startsAt) === shiftStartTime &&
            this.clinicTimeString(ds.endsAt) === shiftEndTime
          );
        });
        const hasBookedAppointments = matchingSchedules.some((ds) =>
          ds.slots.some((slot) => slot.careSessions.length > 0),
        );
        if (hasBookedAppointments) {
          throw new ConflictException(
            'Cannot cancel work schedule while booked appointments remain unresolved',
          );
        }
        const matchingIds = matchingSchedules.map((ds) => ds.id);
        if (matchingIds.length > 0) {
          await client.doctorSchedule.updateMany({
            where: { id: { in: matchingIds } },
            data: { status: DoctorScheduleStatus.CANCELLED },
          });
          await client.appointmentSlot.updateMany({
            where: { doctorScheduleId: { in: matchingIds } },
            data: {
              isBlocked: true,
              blockReason: 'Work schedule cancelled',
            },
          });
        }
      }
      return client.staffWorkSchedule.update({
        where: { id },
        data: {
          status: StaffWorkScheduleStatus.CANCELLED,
          updatedAt: getCurrentTime(),
        },
      });
    });
  }

  async listOwnWorkSchedules(user: CurrentUserDto) {
    return this.repository.findWorkSchedules({ staffUserId: user.id });
  }

  async previewOwnLeaveImpact(
    query: LeaveImpactQueryDto,
    user: CurrentUserDto,
  ) {
    const startsAt = this.parseDate(query.startsAt, 'startsAt');
    const endsAt = this.parseDate(query.endsAt, 'endsAt');
    if (endsAt <= startsAt)
      throw new BadRequestException('Invalid leave range');

    const staff = await this.repository.findStaffUser(user.id);
    if (
      !staff ||
      ![StaffType.DOCTOR, StaffType.RECEPTIONIST].includes(
        staff.role?.name as StaffType,
      )
    )
      throw new ForbiddenException(
        'Only doctors and receptionists can preview leave impact',
      );

    if (!staff.doctor) return { affectedSessions: [] };

    const affectedSessions = await this.repository.findAffectedCareSessions(
      staff.doctor.id,
      startsAt,
      endsAt,
    );
    return {
      affectedSessions: affectedSessions.map((session) => ({
        id: session.id,
        appointmentCode: session.appointment.appointmentCode,
        startsAt: session.appointmentSlot.startsAt,
        endsAt: session.appointmentSlot.endsAt,
        status: session.status,
        specialtyName: session.specialty.name,
      })),
    };
  }

  async createLeaveRequest(input: CreateLeaveRequestDto, user: CurrentUserDto) {
    if (!input.reason?.trim())
      throw new BadRequestException('Reason must contain non-whitespace text');
    if (
      input.requestType !== LeaveRequestType.ABSENT &&
      input.requestType !== LeaveRequestType.PLANNED_LEAVE &&
      input.requestType !== LeaveRequestType.URGENT_ABSENCE
    ) {
      throw new BadRequestException(
        'Only absent, planned leave or urgent absence can be requested',
      );
    }
    const startsAt = this.parseDate(input.startsAt, 'startsAt');
    const endsAt = this.parseDate(input.endsAt, 'endsAt');
    if (endsAt <= startsAt)
      throw new BadRequestException('Invalid leave range');
    if (
      input.requestType !== LeaveRequestType.ABSENT &&
      startsAt <= getCurrentTime()
    )
      throw new BadRequestException('Leave must start in the future');
    const affectedShifts = this.getOverlappingClinicShifts(startsAt, endsAt);
    if (!affectedShifts.length)
      throw new BadRequestException(
        'Khoảng nghỉ không giao với ca làm việc 08:00–12:00 hoặc 13:00–18:00.',
      );
    const noticeHours = Math.floor(
      (startsAt.getTime() - getCurrentTime().getTime()) / 3_600_000,
    );
    if (
      input.requestType === LeaveRequestType.PLANNED_LEAVE &&
      noticeHours < MIN_PLANNED_LEAVE_NOTICE_HOURS
    )
      throw new BadRequestException(
        'Planned leave requires at least 48 hours notice',
      );
    if (
      input.requestType === LeaveRequestType.URGENT_ABSENCE &&
      noticeHours >= MIN_PLANNED_LEAVE_NOTICE_HOURS
    )
      throw new BadRequestException(
        'Use planned leave when notice is at least 48 hours',
      );

    const staff = await this.repository.findStaffUser(user.id);
    if (
      !staff ||
      ![StaffType.DOCTOR, StaffType.RECEPTIONIST].includes(
        staff.role?.name as StaffType,
      )
    )
      throw new ForbiddenException(
        'Only doctors and receptionists can request leave',
      );
    const candidates = await this.repository.findWorkSchedulesForLeave(
      user.id,
      startsAt,
      endsAt,
    );
    const linkedSchedules = candidates.filter((schedule) =>
      affectedShifts.some((shift) => {
        const date = this.clinicDateString(shift.startsAt);
        const effectiveDate = new Date(`${date}T00:00:00.000Z`);
        return (
          schedule.dayOfWeek === this.clinicDayOfWeek(date) &&
          schedule.effectiveFrom <= effectiveDate &&
          (!schedule.effectiveTo || schedule.effectiveTo >= effectiveDate) &&
          this.clinicDateTimeFromTime(date, schedule.startsAt) < endsAt &&
          this.clinicDateTimeFromTime(date, schedule.endsAt) > startsAt
        );
      }),
    );
    if (!linkedSchedules.length)
      throw new BadRequestException(
        'Khoảng nghỉ không giao với ca làm việc đã công bố',
      );
    const request = await this.repository.transaction(async (client) => {
      const isUrgentType =
        input.requestType === LeaveRequestType.URGENT_ABSENCE ||
        input.requestType === LeaveRequestType.ABSENT;
      const affected =
        isUrgentType && staff.doctor?.id
          ? await this.repository.findAffectedCareSessions(
              staff.doctor.id,
              startsAt,
              endsAt,
              client,
            )
          : [];
      const initialStatus = affected.length
        ? LeaveRequestStatus.RESOLVING
        : LeaveRequestStatus.PENDING;
      const created = await this.repository.createLeaveRequest(client, {
        doctorId: staff.doctor?.id ?? null,
        staffUserId: user.id,
        requestType: input.requestType,
        priority: isUrgentType
          ? LeaveRequestPriority.URGENT
          : LeaveRequestPriority.NORMAL,
        startsAt,
        endsAt,
        reason: input.reason.trim(),
        status: initialStatus,
        noticeHours,
      });
      if (linkedSchedules.length) {
        await this.repository.createLeaveRequestSchedules(
          client,
          linkedSchedules.map((schedule) => ({
            leaveRequestId: created.id,
            staffWorkScheduleId: schedule.id,
          })),
        );
      }
      if (affected.length && staff.doctor?.id) {
        await this.createExceptionsForAffected(
          client,
          created.id,
          staff.doctor.id,
          affected,
        );
      }
      await this.recordAudit(
        client,
        user,
        'LEAVE_REQUEST_CREATED',
        'LEAVE_REQUEST',
        created.id,
        {
          requestType: input.requestType,
          scheduleCount: linkedSchedules.length,
          affectedShiftCount: affectedShifts.length,
          affectedSessionCount: affected.length,
          status: initialStatus,
        },
      );
      return created;
    });
    return request;
  }

  private async createExceptionsForAffected(
    client: Prisma.TransactionClient,
    leaveRequestId: string,
    doctorId: string,
    affected: Array<{ id: string; appointmentId: string }>,
  ) {
    const created = [];
    for (const session of affected) {
      created.push(
        await this.repository.createScheduleException(client, {
          leaveRequestId,
          careSessionId: session.id,
          originalDoctorId: doctorId,
          status: ScheduleExceptionStatus.PENDING_REASSIGNMENT,
          reason: 'Chờ quản trị viên đề xuất phương án cho bệnh nhân',
        }),
      );
    }
    if (affected.length) {
      await this.repository.markAppointmentsPendingResolution(client, [
        ...new Set(affected.map((session) => session.appointmentId)),
      ]);
    }
    return created;
  }

  private getOverlappingClinicShifts(startsAt: Date, endsAt: Date) {
    const shifts: Array<{ startsAt: Date; endsAt: Date }> = [];
    const firstDate = clinicDateStart(this.clinicDateString(startsAt));
    const lastDate = clinicDateStart(this.clinicDateString(endsAt));
    for (
      let date = new Date(firstDate);
      date <= lastDate;
      date = new Date(date.getTime() + 86400000)
    ) {
      for (const [shiftStart, shiftEnd] of [
        ['08:00', '12:00'],
        ['13:00', '18:00'],
      ]) {
        const shiftStartsAt = this.clinicDateTime(date, shiftStart);
        const shiftEndsAt = this.clinicDateTime(date, shiftEnd);
        if (shiftStartsAt < endsAt && shiftEndsAt > startsAt) {
          shifts.push({ startsAt: shiftStartsAt, endsAt: shiftEndsAt });
        }
      }
    }
    return shifts;
  }

  listOwnLeaveRequests(user: CurrentUserDto) {
    return this.repository.findLeaveRequests({ staffUserId: user.id });
  }

  async cancelOwnLeaveRequest(id: string, user: CurrentUserDto) {
    const request = await this.repository.findLeaveRequest(id);
    if (!request || request.staffUserId !== user.id)
      throw new NotFoundException('Leave request not found');
    if (request.status !== LeaveRequestStatus.PENDING)
      throw new ConflictException(
        'Only pending leave requests can be cancelled',
      );
    return this.repository.transaction((client) =>
      this.repository.updateLeaveRequest(client, id, {
        status: LeaveRequestStatus.CANCELLED,
      }),
    );
  }

  listLeaveRequests(query: LeaveRequestQueryDto) {
    return this.repository.findLeaveRequests({
      ...(query.status ? { status: query.status } : {}),
      ...(query.requestType ? { requestType: query.requestType } : {}),
      ...(query.priority ? { priority: query.priority } : {}),
    });
  }

  async getLeaveRequest(id: string) {
    const request = await this.repository.findLeaveRequest(id);
    if (!request) throw new NotFoundException('Leave request not found');
    return request;
  }

  async getLeaveImpact(id: string) {
    const request = await this.getLeaveRequest(id);
    if (!request.doctorId || !request.doctor || !request.endsAt)
      return {
        request,
        affectedSessions: [],
        criticalCount: 0,
        replacementDoctors: [],
      };
    const affectedSessions = await this.repository.findAffectedCareSessions(
      request.doctorId,
      request.startsAt,
      request.endsAt,
    );
    const replacementDoctors = await this.repository.findReplacementDoctors(
      request.doctorId,
      request.doctor.specialtyId,
    );
    return {
      request,
      affectedSessions,
      criticalCount: affectedSessions.filter((session) =>
        (CRITICAL_CARE_SESSION_STATUSES as readonly string[]).includes(
          session.status,
        ),
      ).length,
      replacementDoctors,
    };
  }

  getReassignmentPreview(id: string) {
    return this.getLeaveImpact(id);
  }

  async rejectLeaveRequest(
    id: string,
    input: RejectLeaveRequestDto,
    admin: CurrentUserDto,
  ) {
    if (!input.rejectionReason?.trim())
      throw new BadRequestException(
        'Rejection reason must contain non-whitespace text',
      );
    const request = await this.getLeaveRequest(id);
    if (
      request.status !== LeaveRequestStatus.PENDING &&
      request.status !== LeaveRequestStatus.RESOLVING
    )
      throw new ConflictException(
        'Only pending or resolving leave requests can be rejected',
      );
    return this.repository.transaction(async (client) => {
      const current = await this.repository.findLeaveRequest(id, client);
      if (
        !current ||
        (current.status !== LeaveRequestStatus.PENDING &&
          current.status !== LeaveRequestStatus.RESOLVING)
      )
        throw new ConflictException(
          'Leave request changed while it was being reviewed',
        );
      const appointmentIds = [
        ...new Set(
          current.exceptions.map(
            (exception) => exception.careSession.appointmentId,
          ),
        ),
      ];
      if (
        current.status === LeaveRequestStatus.RESOLVING &&
        current.exceptions.some(
          (exception) => exception.status === ScheduleExceptionStatus.RESOLVED,
        )
      )
        throw new ConflictException(
          'A leave request cannot be rejected after a patient has accepted a resolution',
        );
      await client.scheduleReassignment.updateMany({
        where: {
          exception: { leaveRequestId: id },
          status: ScheduleReassignmentStatus.PROPOSED,
        },
        data: { status: ScheduleReassignmentStatus.CANCELLED },
      });
      await client.scheduleException.updateMany({
        where: { leaveRequestId: id, status: { not: 'RESOLVED' } },
        data: { status: ScheduleExceptionStatus.CANCELLED },
      });
      if (appointmentIds.length) {
        await client.appointment.updateMany({
          where: {
            id: { in: appointmentIds },
            status: AppointmentStatus.PENDING_RESOLUTION,
          },
          data: { status: AppointmentStatus.CONFIRMED },
        });
      }
      const updated = await this.repository.updateLeaveRequest(client, id, {
        status: LeaveRequestStatus.REJECTED,
        rejectionReason: input.rejectionReason.trim(),
        reviewedBy: admin.id,
        reviewedAt: getCurrentTime(),
      });
      await this.recordAudit(
        client,
        admin,
        'LEAVE_REQUEST_REJECTED',
        'LEAVE_REQUEST',
        id,
        { status: LeaveRequestStatus.REJECTED },
      );
      return updated;
    });
  }

  async approveLeaveRequest(
    id: string,
    input: ApproveLeaveRequestDto,
    admin: CurrentUserDto,
  ) {
    const request = await this.getLeaveRequest(id);
    if (request.status !== LeaveRequestStatus.PENDING)
      throw new ConflictException(
        'Only pending leave requests can be approved',
      );
    if (input.replacementDoctorId && request.endsAt) {
      const from = clinicDateStart(this.clinicDateString(request.startsAt));
      const until = new Date(
        clinicDateStart(this.clinicDateString(request.endsAt)).getTime() +
          86400000,
      );
      const todayStart = clinicDateStart(
        this.clinicDateString(getCurrentTime()),
      );
      const autoFrom = from > todayStart ? from : todayStart;
      if (until > autoFrom) {
        await this.ensureDefaultDoctorSlots(
          autoFrom,
          until,
          input.replacementDoctorId,
        );
      }
    }

    return this.repository.transaction(async (client) => {
      const current = await this.repository.findLeaveRequest(id, client);
      if (!current || current.status !== LeaveRequestStatus.PENDING)
        throw new ConflictException(
          'Leave request changed while it was being reviewed',
        );
      if (!current.endsAt)
        throw new BadRequestException('Leave request is missing an end date');
      const affected = current.doctorId
        ? await this.repository.findAffectedCareSessions(
            current.doctorId,
            current.startsAt,
            current.endsAt,
            client,
          )
        : [];
      let replacementDoctor = null;
      if (current.doctorId && input.replacementDoctorId) {
        replacementDoctor = await this.repository.findDoctor(
          input.replacementDoctorId,
        );
        if (
          !replacementDoctor ||
          !replacementDoctor.isActive ||
          replacementDoctor.user.status !== UserStatus.ACTIVE ||
          replacementDoctor.user.deletedAt !== null ||
          replacementDoctor.specialtyId !== current.doctor?.specialtyId ||
          replacementDoctor.id === current.doctorId
        ) {
          throw new BadRequestException(
            'Replacement doctor must be active and in the same specialty',
          );
        }
      }

      const createdExceptions = affected.length
        ? await this.createExceptionsForAffected(
            client,
            id,
            current.doctorId!,
            affected,
          )
        : [];
      if (replacementDoctor) {
        for (let i = 0; i < affected.length; i += 1) {
          const session = affected[i];
          const exception = createdExceptions[i];
          const replacementSlot =
            await this.repository.findAvailableReplacementSlotAt(
              replacementDoctor.id,
              session.appointmentSlot.startsAt,
              session.appointmentSlot.endsAt,
              client,
            );
          if (!replacementSlot) {
            throw new ConflictException(
              'Replacement doctor has no available slot for an affected appointment',
            );
          }
          if (
            (await this.repository.isSlotBlockedByLeave(
              replacementDoctor.id,
              replacementSlot.startsAt,
              replacementSlot.endsAt,
              client,
            )) > 0
          ) {
            throw new ConflictException(
              'Replacement doctor is unavailable during the affected appointment',
            );
          }
          await this.repository.createScheduleReassignment(client, {
            exceptionId: exception.id,
            fromDoctorId: current.doctorId!,
            toDoctorId: replacementDoctor.id,
            fromSlotId: session.appointmentSlotId,
            toSlotId: replacementSlot.id,
            status: ScheduleReassignmentStatus.PROPOSED,
            proposedBy: admin.id,
          });
          await this.repository.updateScheduleException(client, exception.id, {
            status: ScheduleExceptionStatus.PROPOSED,
            resolution: ScheduleExceptionResolution.REASSIGNED,
          });
        }
      }
      const nextStatus = affected.length
        ? LeaveRequestStatus.RESOLVING
        : LeaveRequestStatus.APPROVED;
      await this.repository.updateLeaveRequest(client, id, {
        status: nextStatus,
        reviewedBy: admin.id,
        ...(affected.length ? {} : { reviewedAt: getCurrentTime() }),
      });
      if (!affected.length && current.doctorId) {
        await this.repository.markDoctorSchedulesAbsent(
          client,
          current.doctorId,
          current.startsAt,
          current.endsAt,
        );
      }
      await this.recordAudit(
        client,
        admin,
        affected.length
          ? 'LEAVE_REQUEST_RESOLUTION_STARTED'
          : 'LEAVE_REQUEST_APPROVED',
        'LEAVE_REQUEST',
        id,
        {
          replacementDoctorId: replacementDoctor?.id ?? null,
          affectedSessionCount: affected.length,
          status: nextStatus,
        },
      );
      return this.repository.findLeaveRequest(id, client);
    });
  }

  listScheduleExceptions() {
    return this.repository.findScheduleExceptions();
  }

  async getScheduleException(id: string) {
    const exception = await this.repository.findScheduleException(id);
    if (!exception) throw new NotFoundException('Schedule exception not found');
    return exception;
  }

  async confirmReassignment(
    id: string,
    input: ConfirmReassignmentDto,
    admin: CurrentUserDto,
  ) {
    const existing = await this.repository.findScheduleException(id);
    if (!existing) throw new NotFoundException('Schedule exception not found');
    const proposal: ProposeScheduleExceptionDto = {
      resolution: ScheduleExceptionResolution.REASSIGNED,
      toSlotId: input.toSlotId,
    };
    return this.proposeScheduleException(id, proposal, admin);
  }

  async proposeScheduleException(
    id: string,
    input: ProposeScheduleExceptionDto,
    admin: CurrentUserDto,
  ) {
    const existing = await this.repository.findScheduleException(id);
    if (!existing) throw new NotFoundException('Schedule exception not found');
    if (
      existing.status !== ScheduleExceptionStatus.PENDING_REASSIGNMENT ||
      existing.leaveRequest.status !== LeaveRequestStatus.RESOLVING
    )
      throw new ConflictException(
        'The schedule exception is not waiting for an admin proposal',
      );

    const originalSlot = existing.careSession.appointmentSlot;
    if (!originalSlot)
      throw new ConflictException('Original appointment slot is unavailable');
    let targetSlotId = input.toSlotId;
    const targetDoctorId = input.toDoctorId;
    if (
      input.resolution === ScheduleExceptionResolution.REASSIGNED &&
      !targetSlotId &&
      targetDoctorId
    ) {
      const shiftDate = clinicDateStart(
        this.clinicDateString(originalSlot.startsAt),
      );
      await this.ensureDefaultDoctorSlots(
        shiftDate,
        new Date(shiftDate.getTime() + 86400000),
        targetDoctorId,
      );
      const matchingSlot = await this.repository.findAvailableReplacementSlotAt(
        targetDoctorId,
        originalSlot.startsAt,
        originalSlot.endsAt,
      );
      targetSlotId = matchingSlot?.id;
      if (!targetSlotId)
        throw new ConflictException(
          'Selected replacement doctor has no available slot at this appointment time',
        );
    }

    return this.repository.transaction(async (client) => {
      const current = await client.scheduleException.findUnique({
        where: { id },
        include: {
          leaveRequest: true,
          careSession: {
            include: { appointmentSlot: true, appointment: true },
          },
          reassignments: true,
        },
      });
      if (
        !current ||
        current.status !== ScheduleExceptionStatus.PENDING_REASSIGNMENT ||
        current.leaveRequest.status !== LeaveRequestStatus.RESOLVING
      )
        throw new ConflictException(
          'The schedule exception is not waiting for an admin proposal',
        );

      const reason = input.reason?.trim() || null;
      if (input.resolution === ScheduleExceptionResolution.CANCELLED) {
        await client.scheduleReassignment.updateMany({
          where: {
            exceptionId: id,
            status: ScheduleReassignmentStatus.PROPOSED,
          },
          data: { status: ScheduleReassignmentStatus.CANCELLED },
        });
        const proposal = await this.repository.updateScheduleException(
          client,
          id,
          {
            status: ScheduleExceptionStatus.PROPOSED,
            resolution: ScheduleExceptionResolution.CANCELLED,
            reason,
            resolvedBy: null,
            resolvedAt: null,
          },
        );
        await this.recordAudit(
          client,
          admin,
          'SCHEDULE_EXCEPTION_CANCELLATION_PROPOSED',
          'SCHEDULE_EXCEPTION',
          id,
          { resolution: ScheduleExceptionResolution.CANCELLED },
        );
        return proposal;
      }

      if (!targetSlotId)
        throw new BadRequestException(
          'A replacement appointment slot is required for this proposal',
        );
      const replacementSlot = await this.repository.findAppointmentSlot(
        targetSlotId,
        client,
      );
      if (!replacementSlot)
        throw new NotFoundException('Replacement appointment slot not found');
      const replacementDoctorId =
        targetDoctorId ?? replacementSlot.doctorSchedule.doctorId;
      if (
        replacementSlot.doctorSchedule.doctorId !== replacementDoctorId ||
        replacementSlot.doctorSchedule.doctor.specialtyId !==
          current.careSession.specialtyId ||
        replacementSlot.id === current.careSession.appointmentSlotId
      )
        throw new BadRequestException(
          'Replacement slot must be a different slot in the same specialty',
        );
      if (
        input.resolution === ScheduleExceptionResolution.REASSIGNED &&
        (replacementSlot.startsAt.getTime() !==
          originalSlot.startsAt.getTime() ||
          replacementSlot.endsAt.getTime() !== originalSlot.endsAt.getTime())
      )
        throw new BadRequestException(
          'A reassignment must preserve the appointment time',
        );
      if (
        (await this.repository.isSlotBlockedByLeave(
          replacementDoctorId,
          replacementSlot.startsAt,
          replacementSlot.endsAt,
          client,
        )) > 0
      )
        throw new ConflictException(
          'Replacement slot is during approved leave',
        );
      const available = await this.repository.findAvailableReplacementSlotById(
        replacementSlot.id,
        replacementDoctorId,
        client,
      );
      if (!available || available.startsAt <= getCurrentTime())
        throw new ConflictException('Replacement slot is no longer available');

      const previousProposal = await this.repository.findProposedReassignment(
        id,
        client,
      );
      if (previousProposal) {
        await this.repository.updateReassignment(client, previousProposal.id, {
          toDoctorId: replacementDoctorId,
          toSlotId: replacementSlot.id,
          status: ScheduleReassignmentStatus.PROPOSED,
          proposedBy: admin.id,
          proposedAt: getCurrentTime(),
          notes: reason,
        });
      } else {
        await this.repository.createScheduleReassignment(client, {
          exceptionId: id,
          fromDoctorId: current.originalDoctorId,
          toDoctorId: replacementDoctorId,
          fromSlotId: current.careSession.appointmentSlotId,
          toSlotId: replacementSlot.id,
          status: ScheduleReassignmentStatus.PROPOSED,
          proposedBy: admin.id,
          notes: reason,
        });
      }
      const proposal = await this.repository.updateScheduleException(
        client,
        id,
        {
          status: ScheduleExceptionStatus.PROPOSED,
          resolution: input.resolution,
          reason,
          resolvedBy: null,
          resolvedAt: null,
        },
      );
      await this.recordAudit(
        client,
        admin,
        'SCHEDULE_EXCEPTION_APPOINTMENT_PROPOSED',
        'SCHEDULE_EXCEPTION',
        id,
        {
          resolution: input.resolution,
          toSlotId: replacementSlot.id,
          toDoctorId: replacementDoctorId,
        },
      );
      return proposal;
    });
  }

  listMyScheduleExceptionProposals(user: CurrentUserDto) {
    return this.repository.findPatientScheduleExceptions(user.id);
  }

  async respondToScheduleException(
    id: string,
    input: RespondScheduleExceptionDto,
    user: CurrentUserDto,
  ) {
    return this.repository.transaction(async (client) => {
      const exception = await this.repository.findPatientScheduleException(
        id,
        user.id,
        client,
      );
      if (!exception)
        throw new NotFoundException('Schedule proposal not found');
      if (
        exception.status !== ScheduleExceptionStatus.PROPOSED ||
        exception.leaveRequest.status !== LeaveRequestStatus.RESOLVING
      )
        throw new ConflictException(
          'This proposal is no longer awaiting a response',
        );

      const proposedResolution = exception.resolution;
      if (!proposedResolution)
        throw new ConflictException('The proposal has no resolution type');
      const terminalCareSessionStatuses: CareSessionStatus[] = [
        CareSessionStatus.COMPLETED,
        CareSessionStatus.CANCELLED,
        CareSessionStatus.NO_SHOW,
      ];
      if (terminalCareSessionStatuses.includes(exception.careSession.status)) {
        throw new ConflictException(
          'The care session is no longer eligible for schedule resolution',
        );
      }
      const reassignment = exception.reassignments.find(
        (item) => item.status === ScheduleReassignmentStatus.PROPOSED,
      );

      if (input.decision === 'REJECT') {
        if (reassignment) {
          await this.repository.updateReassignment(client, reassignment.id, {
            status: ScheduleReassignmentStatus.REJECTED,
          });
        }
        await this.repository.updateScheduleException(client, id, {
          status: ScheduleExceptionStatus.PENDING_REASSIGNMENT,
          resolution: null,
          reason: 'Bệnh nhân chưa đồng ý với phương án được đề xuất',
          resolvedBy: null,
          resolvedAt: null,
        });
        await this.recordAudit(
          client,
          user,
          'SCHEDULE_EXCEPTION_PROPOSAL_REJECTED',
          'SCHEDULE_EXCEPTION',
          id,
          { decision: input.decision },
        );
        return {
          exceptionId: id,
          status: ScheduleExceptionStatus.PENDING_REASSIGNMENT,
        };
      }

      if (proposedResolution === ScheduleExceptionResolution.CANCELLED) {
        await client.careSession.update({
          where: { id: exception.careSessionId },
          data: { status: CareSessionStatus.CANCELLED },
        });
        const activeSessions = await client.careSession.count({
          where: {
            appointmentId: exception.careSession.appointmentId,
            status: {
              notIn: [CareSessionStatus.CANCELLED, CareSessionStatus.NO_SHOW],
            },
          },
        });
        if (!activeSessions) {
          await client.appointment.update({
            where: { id: exception.careSession.appointmentId },
            data: {
              status: AppointmentStatus.CANCELLED,
              cancellationReason:
                'Bệnh nhân xác nhận hủy do lịch bác sĩ thay đổi',
              cancelledAt: getCurrentTime(),
              cancelledBy: user.id,
            },
          });
        }
      } else {
        if (!reassignment?.toDoctorId || !reassignment.toSlotId)
          throw new ConflictException(
            'The replacement appointment slot is missing',
          );
        const slot = await this.repository.findAvailableReplacementSlotById(
          reassignment.toSlotId,
          reassignment.toDoctorId,
          client,
        );
        if (!slot || slot.startsAt <= getCurrentTime())
          throw new ConflictException(
            'The proposed appointment slot is no longer available',
          );
        const overlapping = await client.careSession.count({
          where: {
            id: { not: exception.careSessionId },
            appointment: {
              patientId: exception.careSession.appointment.patientId,
              status: AppointmentStatus.CONFIRMED,
            },
            status: {
              notIn: [CareSessionStatus.CANCELLED, CareSessionStatus.NO_SHOW],
            },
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
        if (
          slot.doctorSchedule.doctor.specialtyId !==
          exception.careSession.specialtyId
        )
          throw new ConflictException(
            'The proposed slot is in another specialty',
          );
        if (
          (await this.repository.isSlotBlockedByLeave(
            reassignment.toDoctorId,
            slot.startsAt,
            slot.endsAt,
            client,
          )) > 0
        )
          throw new ConflictException(
            'The proposed slot is during approved leave',
          );

        await this.repository.updateCareSessionSlot(
          client,
          exception.careSessionId,
          slot.id,
        );
        await this.repository.updateReassignment(client, reassignment.id, {
          status: ScheduleReassignmentStatus.CONFIRMED,
          confirmedBy: user.id,
          confirmedAt: getCurrentTime(),
        });
      }

      await this.repository.updateScheduleException(client, id, {
        status: ScheduleExceptionStatus.RESOLVED,
        resolution: proposedResolution,
        resolvedBy: user.id,
        resolvedAt: getCurrentTime(),
      });
      const unresolvedAppointmentExceptions =
        await this.repository.countUnresolvedAppointmentExceptions(
          exception.careSession.appointmentId,
          client,
        );
      if (!unresolvedAppointmentExceptions) {
        const activeSessions = await client.careSession.count({
          where: {
            appointmentId: exception.careSession.appointmentId,
            status: {
              notIn: [CareSessionStatus.CANCELLED, CareSessionStatus.NO_SHOW],
            },
          },
        });
        await client.appointment.update({
          where: { id: exception.careSession.appointmentId },
          data: {
            status: activeSessions
              ? AppointmentStatus.CONFIRMED
              : AppointmentStatus.CANCELLED,
          },
        });
      }
      await this.recordAudit(
        client,
        user,
        'SCHEDULE_EXCEPTION_PROPOSAL_ACCEPTED',
        'SCHEDULE_EXCEPTION',
        id,
        { resolution: proposedResolution },
      );
      await this.completeLeaveRequestIfResolved(
        client,
        exception.leaveRequestId,
        user,
      );
      return {
        exceptionId: id,
        status: ScheduleExceptionStatus.RESOLVED,
        resolution: proposedResolution,
      };
    });
  }

  private async completeLeaveRequestIfResolved(
    client: Prisma.TransactionClient,
    leaveRequestId: string,
    actor: CurrentUserDto,
  ) {
    const leaveRequest = await client.leaveRequest.findUnique({
      where: { id: leaveRequestId },
      include: { exceptions: true },
    });
    if (
      !leaveRequest ||
      leaveRequest.status !== LeaveRequestStatus.RESOLVING ||
      leaveRequest.exceptions.some(
        (exception) => exception.status !== ScheduleExceptionStatus.RESOLVED,
      )
    )
      return;

    await this.repository.updateLeaveRequest(client, leaveRequestId, {
      status: LeaveRequestStatus.APPROVED,
      reviewedBy: leaveRequest.reviewedBy ?? actor.id,
      reviewedAt: getCurrentTime(),
    });
    if (leaveRequest.doctorId && leaveRequest.endsAt) {
      await this.repository.markDoctorSchedulesAbsent(
        client,
        leaveRequest.doctorId,
        leaveRequest.startsAt,
        leaveRequest.endsAt,
      );
    }
    await this.auditLogs.record(
      {
        actor:
          actor.role === UserRole.ADMIN
            ? {
                type: 'USER',
                id: actor.id,
                name: actor.name,
                role: UserRole.ADMIN,
              }
            : { type: 'SYSTEM' },
        actionCode: 'LEAVE_REQUEST_APPROVED',
        module: 'SCHEDULES',
        targetType: 'LEAVE_REQUEST',
        targetId: leaveRequestId,
        result: AuditLogResult.SUCCESS,
        after: {
          status: LeaveRequestStatus.APPROVED,
          reviewedBy: leaveRequest.reviewedBy ?? actor.id,
        },
      },
      client,
    );
  }

  private parseDate(value: string, field: string): Date {
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime()))
      throw new BadRequestException(`${field} must be a valid ISO date`);
    return parsed;
  }

  private assertWeekday(dayOfWeek: number): void {
    if (dayOfWeek < 1 || dayOfWeek > WORKING_DAYS_PER_WEEK)
      throw new BadRequestException('dayOfWeek must be between 1 and 7');
  }
}
