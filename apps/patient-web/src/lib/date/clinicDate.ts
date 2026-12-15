export const CLINIC_TIME_ZONE = "Asia/Ho_Chi_Minh";
export const CLINIC_OPEN_MINUTES = 8 * 60;
export const CLINIC_MORNING_END_MINUTES = 12 * 60;
export const CLINIC_MORNING_LAST_SLOT_MINUTES = 11 * 60 + 30;
export const CLINIC_AFTERNOON_LAST_SLOT_MINUTES = 17 * 60 + 30;
export const CLINIC_CLOSE_MINUTES = 18 * 60;
export const CHECK_IN_GRACE_MINUTES = 15;
export const CHECK_IN_GRACE_MS = CHECK_IN_GRACE_MINUTES * 60 * 1000;
export const BOOKABLE_DAYS_AHEAD = 10;

const WEEKDAY_INDEX_BY_SHORT: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

const WEEKDAY_FULL_VI = [
  "Chủ Nhật",
  "Thứ Hai",
  "Thứ Ba",
  "Thứ Tư",
  "Thứ Năm",
  "Thứ Sáu",
  "Thứ Bảy",
] as const;

const PARTS_FORMATTER = new Intl.DateTimeFormat("en-US", {
  timeZone: CLINIC_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  weekday: "short",
  hourCycle: "h23",
});

const pad = (value: number) => String(value).padStart(2, "0");

export type ClinicDateParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  weekday: number;
};

export function getClinicDateParts(date: Date): ClinicDateParts {
  const parts = PARTS_FORMATTER.formatToParts(date);
  let year = 0;
  let month = 1;
  let day = 1;
  let hour = 0;
  let minute = 0;
  let weekday = 0;

  for (const part of parts) {
    switch (part.type) {
      case "year":
        year = Number(part.value);
        break;
      case "month":
        month = Number(part.value);
        break;
      case "day":
        day = Number(part.value);
        break;
      case "hour":
        hour = Number(part.value) % 24;
        break;
      case "minute":
        minute = Number(part.value);
        break;
      case "weekday":
        weekday = WEEKDAY_INDEX_BY_SHORT[part.value] ?? 0;
        break;
      default:
        break;
    }
  }

  return { year, month, day, hour, minute, weekday };
}

export function formatClinicDateKey(date: Date): string {
  const { year, month, day } = getClinicDateParts(date);
  return `${year}-${pad(month)}-${pad(day)}`;
}

export function formatClinicDateVN(date: Date): string {
  const { year, month, day } = getClinicDateParts(date);
  return `${pad(day)}/${pad(month)}/${year}`;
}

export function formatClinicTime(date: Date): string {
  const { hour, minute } = getClinicDateParts(date);
  return `${pad(hour)}:${pad(minute)}`;
}

export function formatClinicTimeValue(value: string): string {
  return formatClinicTime(new Date(value));
}

export function getClinicMinutesOfDay(date: Date): number {
  const { hour, minute } = getClinicDateParts(date);
  return hour * 60 + minute;
}

export function formatClinicWeekdayShort(date: Date): string {
  const { weekday } = getClinicDateParts(date);
  return weekday === 0 ? "CN" : `T${weekday + 1}`;
}

export function formatClinicWeekdayFull(date: Date): string {
  const { weekday } = getClinicDateParts(date);
  return WEEKDAY_FULL_VI[weekday] ?? WEEKDAY_FULL_VI[0];
}

export function isClinicClosedForDay(now: Date): boolean {
  return getClinicMinutesOfDay(now) >= CLINIC_CLOSE_MINUTES;
}

export function hasRemainingBookableSlotsToday(now: Date): boolean {
  return getClinicMinutesOfDay(now) < CLINIC_AFTERNOON_LAST_SLOT_MINUTES;
}

export function shouldDefaultToAfternoonSession(now: Date): boolean {
  const minutes = getClinicMinutesOfDay(now);
  return (
    minutes >= CLINIC_MORNING_LAST_SLOT_MINUTES &&
    minutes < CLINIC_AFTERNOON_LAST_SLOT_MINUTES
  );
}

export function buildClinicDays(now: Date, count: number): Date[] {
  const startKey = formatClinicDateKey(now);
  const startUtcMs = new Date(`${startKey}T00:00:00+07:00`).getTime();
  return Array.from(
    { length: count },
    (_, index) => new Date(startUtcMs + index * 86_400_000),
  );
}

export function buildBookableClinicDays(now: Date, count: number): Date[] {
  const startKey = formatClinicDateKey(now);
  const startOffsetDays = hasRemainingBookableSlotsToday(now) ? 0 : 1;
  const startUtcMs =
    new Date(`${startKey}T00:00:00+07:00`).getTime() +
    startOffsetDays * 86_400_000;
  return Array.from(
    { length: count },
    (_, index) => new Date(startUtcMs + index * 86_400_000),
  );
}

export function getClinicDaysFromNow(target: Date, now: Date): number {
  const targetDayMs = new Date(
    `${formatClinicDateKey(target)}T00:00:00+07:00`,
  ).getTime();
  const todayMs = new Date(
    `${formatClinicDateKey(now)}T00:00:00+07:00`,
  ).getTime();
  return Math.round((targetDayMs - todayMs) / 86_400_000);
}

