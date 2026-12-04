import {
  formatClinicDateKey,
  formatClinicDateVN,
  formatClinicTime,
  formatClinicWeekdayFull,
  getClinicDateParts,
} from "@/lib/date/clinicDate";
import type { Appointment } from "../data";

export const WEEKDAYS = [
  "Chủ Nhật",
  "Thứ Hai",
  "Thứ Ba",
  "Thứ Tư",
  "Thứ Năm",
  "Thứ Sáu",
  "Thứ Bảy",
];
export const CUTOFF_HOURS = 2;
export const MAX_RESCHEDULE = 2;

export const pad = (n: number) => String(n).padStart(2, "0");

export function startOf(a: Appointment, now: Date) {
  if (a.startsAt) return new Date(a.startsAt);
  const [h, m] = a.time.split(":").map(Number);
  const baseMs = new Date(
    `${formatClinicDateKey(now)}T00:00:00+07:00`,
  ).getTime();
  return new Date(baseMs + a.daysFromNow * 86_400_000 + (h * 60 + m) * 60_000);
}

export const dayText = (d: Date) =>
  `${formatClinicWeekdayFull(d)}, ${formatClinicDateVN(d)}`;

export const fullText = (d: Date) => {
  const { hour } = getClinicDateParts(d);
  return `${formatClinicTime(d)} - ${hour < 12 ? "Sáng" : "Chiều"} ${dayText(d)}`;
};

export const minToText = (m: number) =>
  `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;

export function withinCutoff(a: Appointment, now: Date) {
  return startOf(a, now).getTime() - now.getTime() >= CUTOFF_HOURS * 3600_000;
}

export function canReschedule(a: Appointment, now: Date) {
  return withinCutoff(a, now) && (a.rescheduleCount ?? 0) < MAX_RESCHEDULE;
}
