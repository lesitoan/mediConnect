import { apiRequest } from './apiClient';

export type AppointmentStatus =
  | 'confirmed'
  | 'pending'
  | 'completed'
  | 'cancelled'
  | 'waiting-payment'
  | 'no-show'
  | 'incomplete'
  | 'skipped';

export type Appointment = {
  id: string;
  code: string;
  status: AppointmentStatus;
  specialty: string;
  doctorName: string;
  expertise: string;
  rating?: number;
  doctorImageUrl?: string;
  time: string;
  weekday: string;
  date: string;
  startsAt?: string;
  appointmentSlotId?: string;
  doctorId?: string;
  room: string;
  building: string;
  advanceFee?: number;
  rescheduleCount?: number;
};

export type AvailabilityLevel = 'available' | 'limited' | 'full';

export type TimeSlot = {
  time: string;
  period: 'morning' | 'afternoon';
  isAvailable: boolean;
  id?: string;
};

export type ScheduleDay = {
  date: string;
  shortWeekday: string;
  weekday: string;
  day: string;
  availability: AvailabilityLevel;
  slots: TimeSlot[];
};

export type RescheduleChange = {
  day: ScheduleDay;
  time: string;
  reason: string;
};

export const RESCHEDULE_REASONS = [
  'Bận lịch công tác đột xuất',
  'Cần dời ngày theo sức khỏe',
  'Trùng lịch khám chuyên khoa khác',
  'Lý do cá nhân khác',
];

export const formatFee = (amount: number) =>
  `${String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} đ`;

type ApiCareSession = {
  status?: string | null;
  queueNumber?: number | null;
  specialty?: { name?: string | null } | null;
  appointmentSlot?: {
    id?: string | null;
    startsAt?: string | null;
    endsAt?: string | null;
    doctorSchedule?: {
      doctor?: {
        id?: string | null;
        qualification?: string | null;
        avatarUrl?: string | null;
        user?: { fullName?: string | null } | null;
        specialty?: { name?: string | null; roomCode?: string | null } | null;
      } | null;
    } | null;
  } | null;
};

type ApiAppointment = {
  id: string;
  appointmentCode?: string | null;
  status?: string | null;
  rescheduleCount?: number | null;
  careSessions?: ApiCareSession[] | null;
  invoices?: Array<{ totalAmount?: string | number | null } | null> | null;
};

type ApiAvailability = {
  items: Array<{
    id: string;
    startsAt: string;
    endsAt: string;
  }>;
  total: number;
};

const CLINIC_TIME_ZONE = 'Asia/Ho_Chi_Minh';
const DAYS_TO_SHOW = 7;
const WEEKDAY_LABELS = ['CN', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];

function getClinicDateKey(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: CLINIC_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const year = parts.find((part) => part.type === 'year')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  const day = parts.find((part) => part.type === 'day')?.value;
  if (!year || !month || !day) throw new Error('Không thể xác định ngày khám.');
  return `${year}-${month}-${day}`;
}

function addDays(dateKey: string, days: number): string {
  const [year, month, day] = dateKey.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, '0'),
    String(date.getUTCDate()).padStart(2, '0'),
  ].join('-');
}

function getClinicTime(value: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: CLINIC_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(value));
}

function getWeekday(value: Date): string {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: CLINIC_TIME_ZONE,
    weekday: 'long',
  }).format(value);
}

function getDisplayDate(value: Date): string {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: CLINIC_TIME_ZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(value);
}

function mapStatus(
  appointmentStatus: string | null | undefined,
  sessionStatus: string | null | undefined,
  startsAt: string | undefined,
): AppointmentStatus {
  if (appointmentStatus === 'CANCELLED' || sessionStatus === 'CANCELLED') {
    return 'cancelled';
  }
  if (sessionStatus === 'COMPLETED') return 'completed';
  if (sessionStatus === 'WAITING_PAYMENT') return 'waiting-payment';
  if (sessionStatus === 'NO_SHOW') return 'no-show';
  if (sessionStatus === 'INCOMPLETE') return 'incomplete';
  if (
    sessionStatus === 'SKIPPED' ||
    (sessionStatus === 'SCHEDULED' &&
      !!startsAt &&
      new Date(startsAt).getTime() < Date.now())
  ) {
    return 'skipped';
  }
  if (appointmentStatus === 'PENDING_RESOLUTION') return 'pending';
  return 'confirmed';
}

function mapAppointment(appointment: ApiAppointment): Appointment {
  const session = appointment.careSessions?.[0];
  const slot = session?.appointmentSlot;
  const doctor = slot?.doctorSchedule?.doctor;
  const startsAt = slot?.startsAt ?? undefined;
  const validStart = startsAt ? new Date(startsAt) : null;
  const startsAtDate =
    validStart && !Number.isNaN(validStart.getTime()) ? validStart : new Date();
  const roomCode = doctor?.specialty?.roomCode;
  const invoiceAmount = appointment.invoices?.[0]?.totalAmount;
  const advanceFee =
    invoiceAmount === null || invoiceAmount === undefined
      ? undefined
      : Number(invoiceAmount);

  return {
    id: appointment.id,
    code: appointment.appointmentCode ?? 'Chưa có mã',
    status: mapStatus(appointment.status, session?.status, startsAt),
    specialty:
      session?.specialty?.name ??
      doctor?.specialty?.name ??
      'Chưa cập nhật',
    doctorName: doctor?.user?.fullName ?? 'Chưa phân công bác sĩ',
    expertise: doctor?.qualification ?? 'Bác sĩ',
    ...(doctor?.avatarUrl ? { doctorImageUrl: doctor.avatarUrl } : {}),
    time: startsAt ? getClinicTime(startsAt) : 'Chưa xác định',
    weekday: getWeekday(startsAtDate),
    date: getDisplayDate(startsAtDate),
    ...(startsAt ? { startsAt } : {}),
    ...(slot?.id ? { appointmentSlotId: slot.id } : {}),
    ...(doctor?.id ? { doctorId: doctor.id } : {}),
    room: roomCode ? `Phòng ${roomCode}` : 'Chưa cập nhật',
    building: '',
    ...(advanceFee !== undefined && Number.isFinite(advanceFee)
      ? { advanceFee }
      : {}),
    ...(appointment.rescheduleCount !== null &&
    appointment.rescheduleCount !== undefined
      ? { rescheduleCount: appointment.rescheduleCount }
      : {}),
  };
}

export async function getAppointments(): Promise<Appointment[]> {
  const appointments = await apiRequest<ApiAppointment[]>('/me/appointments');
  return appointments.map(mapAppointment);
}

export async function getAppointmentById(id: string): Promise<Appointment | null> {
  if (!id) return null;
  const appointment = await apiRequest<ApiAppointment>(
    `/me/appointments/${encodeURIComponent(id)}`,
  );
  return mapAppointment(appointment);
}

export async function getScheduleDays(appointmentId: string): Promise<ScheduleDay[]> {
  const appointment = await getAppointmentById(appointmentId);
  if (!appointment) return [];
  if (!appointment.doctorId) {
    throw new Error('Lịch hẹn chưa có thông tin bác sĩ để đổi lịch.');
  }

  const today = getClinicDateKey(new Date());
  const dateKeys = Array.from({ length: DAYS_TO_SHOW }, (_, index) =>
    addDays(today, index),
  );
  const doctorId = appointment.doctorId;
  const dailyAvailability = await Promise.all(
    dateKeys.map(async (dateKey) => {
      const query = new URLSearchParams({
        date: dateKey,
        doctorId,
      });
      const response = await apiRequest<ApiAvailability>(
        `/appointments/availability?${query.toString()}`,
        {},
        { authRequired: false },
      );
      return { dateKey, items: response.items };
    }),
  );

  return dailyAvailability.map(({ dateKey, items }) => {
    const [year, month, day] = dateKey.split('-').map(Number);
    const clinicDate = new Date(`${dateKey}T12:00:00+07:00`);
    const slots = items
      .slice()
      .sort((left, right) => left.startsAt.localeCompare(right.startsAt))
      .map((item) => ({
        id: item.id,
        time: getClinicTime(item.startsAt),
        period:
          Number(getClinicTime(item.startsAt).slice(0, 2)) < 12
            ? ('morning' as const)
            : ('afternoon' as const),
        isAvailable: true,
      }));
    return {
      date: `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`,
      shortWeekday: WEEKDAY_LABELS[clinicDate.getUTCDay()],
      weekday: getWeekday(clinicDate),
      day: String(day).padStart(2, '0'),
      availability: slots.length > 0 ? 'available' : 'full',
      slots,
    };
  });
}

export async function rescheduleAppointment(
  appointmentId: string,
  change: RescheduleChange,
): Promise<void> {
  const selectedSlot = change.day.slots.find(
    (slot) => slot.time === change.time && slot.isAvailable,
  );
  if (!selectedSlot?.id) {
    throw new Error('Không tìm thấy khung giờ mới. Vui lòng chọn lại.');
  }
  await apiRequest(
    `/me/appointments/${encodeURIComponent(appointmentId)}/reschedule`,
    {
      method: 'POST',
      body: JSON.stringify({ newAppointmentSlotId: selectedSlot.id }),
    },
  );
}

export async function cancelAppointment(
  appointmentId: string,
  reason = 'Bệnh nhân yêu cầu hủy lịch',
): Promise<void> {
  await apiRequest(
    `/me/appointments/${encodeURIComponent(appointmentId)}/cancel`,
    {
      method: 'POST',
      body: JSON.stringify({ reason }),
    },
  );
}
