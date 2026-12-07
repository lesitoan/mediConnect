import { apiRequest } from './apiClient';

export type Doctor = {
  id: string;
  fullName: string;
  academicTitle?: string;
  experience?: string;
  position?: string;
  rating?: number;
  photoUrl?: string;
};

export type ScheduleDay = {
  dateKey: string;
  day: number;
  month: number;
  year: number;
  weekdayLabel: string;
  availableDoctorCount: number;
  isFullyBooked: boolean;
  isAvailabilityChecked?: boolean;
};

const DAYS_AHEAD = 14;
const WEEKDAY_LABELS = ['CN', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];

const toDateKey = (date: Date) => {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
};

const parseDateKey = (dateKey: string) => {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(year, month - 1, day);
};

export type ShiftId = 'MORNING' | 'AFTERNOON';

export type TimeSlot = {
  id: string;
  startTime: string;
  endTime: string;
  isAvailable: boolean;
};

export type ShiftSchedule = {
  id: ShiftId;
  label: string;
  startTime: string;
  endTime: string;
  slots: TimeSlot[];
};

export const SLOT_DURATION_MINUTES = 30;

export type PublicAvailabilitySlot = {
  id: string;
  startsAt: string;
  endsAt: string;
  doctor: {
    id: string;
    name?: string;
    fullName?: string;
    displayName?: string;
    user?: {
      name?: string;
      fullName?: string;
    };
    specialty?: {
      id: string;
      name: string;
    };
  };
};

type PublicAvailabilityResponse = {
  items: PublicAvailabilitySlot[];
  total: number;
};

type AvailabilityFilters = {
  doctorId?: string;
  specialtyId?: string;
};

const AVAILABILITY_PAGE_SIZE = 50;

export function getClinicDateKey(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const year = parts.find((part) => part.type === 'year')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  const day = parts.find((part) => part.type === 'day')?.value;
  if (!year || !month || !day) {
    throw new Error('Không thể xác định ngày lịch khám.');
  }
  return `${year}-${month}-${day}`;
}

export function getUpcomingScheduleDays(): ScheduleDay[] {
  const dateFrom = getClinicDateKey(new Date());
  return Array.from({ length: DAYS_AHEAD }, (_, index) => {
    const date = parseDateKey(dateFrom);
    date.setDate(date.getDate() + index);
    return {
      dateKey: toDateKey(date),
      day: date.getDate(),
      month: date.getMonth() + 1,
      year: date.getFullYear(),
      weekdayLabel: WEEKDAY_LABELS[date.getDay()],
      availableDoctorCount: 0,
      isFullyBooked: false,
      isAvailabilityChecked: false,
    };
  });
}

function getClinicTime(value: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(value));
}

export async function getScheduleDays(specialtyId: string): Promise<ScheduleDay[]> {
  const dateFrom = getClinicDateKey(new Date());
  const endDate = parseDateKey(dateFrom);
  endDate.setDate(endDate.getDate() + DAYS_AHEAD - 1);
  const dateTo = toDateKey(endDate);
  const slots = await getPublicAvailability(dateFrom, dateTo, { specialtyId });
  const doctorsByDate = new Map<string, Set<string>>();

  slots.forEach((slot) => {
    const dateKey = getClinicDateKey(new Date(slot.startsAt));
    const doctorIds = doctorsByDate.get(dateKey) ?? new Set<string>();
    doctorIds.add(slot.doctor.id);
    doctorsByDate.set(dateKey, doctorIds);
  });

  return Array.from({ length: DAYS_AHEAD }, (_, index) => {
    const date = parseDateKey(dateFrom);
    date.setDate(date.getDate() + index);
    const dateKey = toDateKey(date);
    const availableDoctorCount = doctorsByDate.get(dateKey)?.size ?? 0;
    return {
      dateKey,
      day: date.getDate(),
      month: date.getMonth() + 1,
      year: date.getFullYear(),
      weekdayLabel: WEEKDAY_LABELS[date.getDay()],
      availableDoctorCount,
      isFullyBooked: availableDoctorCount === 0,
      isAvailabilityChecked: true,
    };
  });
}

export async function getAvailableDoctors(
  specialtyId: string,
  dateKey: string,
): Promise<Doctor[]> {
  const slots = await getPublicAvailability(dateKey, dateKey, { specialtyId });
  const doctors = new Map<string, Doctor>();

  slots.forEach((slot) => {
    const doc = slot.doctor;
    if (!doc?.id || doctors.has(doc.id)) return;
    const resolvedName =
      doc.fullName ?? doc.name ?? doc.displayName ?? doc.user?.fullName ?? doc.user?.name ?? '';
    doctors.set(doc.id, {
      id: doc.id,
      fullName: resolvedName.trim() || 'Bác sĩ',
    });
  });

  return Array.from(doctors.values());
}

export async function getPublicAvailability(
  dateFrom: string,
  dateTo: string,
  filters: AvailabilityFilters = {},
  signal?: AbortSignal,
): Promise<PublicAvailabilitySlot[]> {
  const fetchPage = async (page: number) => {
    const query = new URLSearchParams({
      dateFrom,
      dateTo,
      page: String(page),
      limit: String(AVAILABILITY_PAGE_SIZE),
    });
    if (filters.doctorId) query.set('doctorId', filters.doctorId);
    if (filters.specialtyId) query.set('specialtyId', filters.specialtyId);

    const result = await apiRequest<PublicAvailabilityResponse>(
      `/schedules/ai-availability?${query.toString()}`,
      { signal },
      { authRequired: false },
    );
    return result;
  };

  const items: PublicAvailabilitySlot[] = [];
  let page = 1;
  let total = 0;
  let pageItems: PublicAvailabilitySlot[];

  do {
    const result = await fetchPage(page);
    pageItems = result.items;
    total = result.total;
    items.push(...pageItems);
    page += 1;
  } while (items.length < total && pageItems.length > 0);

  return items;
}

export async function getDoctorScheduleDays(
  doctorId: string,
  signal?: AbortSignal,
): Promise<ScheduleDay[]> {
  const dateFrom = getClinicDateKey(new Date());
  const endDate = parseDateKey(dateFrom);
  endDate.setDate(endDate.getDate() + DAYS_AHEAD - 1);
  const dateTo = toDateKey(endDate);
  const slots = await getPublicAvailability(dateFrom, dateTo, { doctorId }, signal);
  const doctorsByDate = new Map<string, Set<string>>();

  slots.forEach((slot) => {
    const dateKey = getClinicDateKey(new Date(slot.startsAt));
    const doctorIds = doctorsByDate.get(dateKey) ?? new Set<string>();
    doctorIds.add(slot.doctor.id);
    doctorsByDate.set(dateKey, doctorIds);
  });

  return Array.from({ length: DAYS_AHEAD }, (_, index) => {
    const date = parseDateKey(dateFrom);
    date.setDate(date.getDate() + index);
    const dateKey = toDateKey(date);
    const doctorCount = doctorsByDate.get(dateKey)?.size ?? 0;
    const localDate = parseDateKey(dateKey);
    return {
      dateKey,
      day: localDate.getDate(),
      month: localDate.getMonth() + 1,
      year: localDate.getFullYear(),
      weekdayLabel: WEEKDAY_LABELS[localDate.getDay()],
      availableDoctorCount: doctorCount,
      isFullyBooked: doctorCount === 0,
      isAvailabilityChecked: true,
    };
  });
}

const SHIFT_DEFINITIONS: { id: ShiftId; label: string; start: number; end: number }[] = [
  { id: 'MORNING', label: 'Ca Buổi Sáng', start: 7 * 60 + 30, end: 11 * 60 + 30 },
  { id: 'AFTERNOON', label: 'Ca Buổi Chiều', start: 13 * 60 + 30, end: 16 * 60 + 30 },
];

const padTwoDigits = (value: number) => String(value).padStart(2, '0');

const minutesToTime = (minutes: number) =>
  `${padTwoDigits(Math.floor(minutes / 60))}:${padTwoDigits(minutes % 60)}`;

export async function getDoctorTimeSlots(
  doctorId: string,
  dateKey: string,
  signal?: AbortSignal,
): Promise<ShiftSchedule[]> {
  const slots = await getPublicAvailability(dateKey, dateKey, { doctorId }, signal);
  const shifts: Record<ShiftId, TimeSlot[]> = {
    MORNING: [],
    AFTERNOON: [],
  };

  slots.forEach((slot) => {
    const startTime = getClinicTime(slot.startsAt);
    const endTime = getClinicTime(slot.endsAt);
    const shiftId: ShiftId = Number(startTime.slice(0, 2)) < 12
      ? 'MORNING'
      : 'AFTERNOON';
    shifts[shiftId].push({
      id: slot.id,
      startTime,
      endTime,
      isAvailable: true,
    });
  });

  return SHIFT_DEFINITIONS.map((definition) => ({
    id: definition.id,
    label: definition.label,
    startTime: minutesToTime(definition.start),
    endTime: minutesToTime(definition.end),
    slots: shifts[definition.id],
  }));
}

export async function getTimeSlots(
  doctorId: string,
  dateKey: string,
  signal?: AbortSignal,
): Promise<ShiftSchedule[]> {
  return getDoctorTimeSlots(doctorId, dateKey, signal);
}