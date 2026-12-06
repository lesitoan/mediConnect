"use client";

import Link from "next/link";
import {
  Calendar,
  Clock,
  Eye,
  FileText,
  MapPin,
  QrCode,
  Star,
  X,
} from "@/components/layout/icons";
import { APPOINTMENT_STATUS_BADGE, type Appointment } from "../data";
import {
  canReschedule,
  CUTOFF_HOURS,
  MAX_RESCHEDULE,
  startOf,
  withinCutoff,
} from "./dateUtils";

const BUTTON_CLASS =
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-2 text-[11px] font-bold transition disabled:cursor-not-allowed disabled:opacity-50";

type Props = {
  appt: Appointment;
  now: Date;
  onDetail: (a: Appointment) => void;
  onQr: (a: Appointment) => void;
  onReschedule: (a: Appointment) => void;
  onCancel: (a: Appointment) => void;
  onReview: (a: Appointment) => void;
  onMedicalRecord: (a: Appointment) => void;
};

function formatDate(date: Date) {
  return new Intl.DateTimeFormat("vi-VN", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(date);
}

function formatTimeRange(start: Date) {
  const end = new Date(start.getTime() + 30 * 60 * 1000);
  const format = new Intl.DateTimeFormat("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Ho_Chi_Minh",
  });
  return `${format.format(start)} - ${format.format(end)}`;
}

export default function AppointmentHistoryCard({
  appt,
  now,
  onDetail,
  onQr,
  onReschedule,
  onCancel,
  onReview,
  onMedicalRecord,
}: Props) {
  const start = startOf(appt, now);
  const statusBadge = APPOINTMENT_STATUS_BADGE[appt.kind];
  const isEditableScheduled =
    appt.kind === "CONFIRMED" || appt.kind === "FOLLOWUP";
  const hasMultipleCareSessions = (appt.careSessionsSummary?.length ?? 1) > 1;
  const isCompleted = appt.kind === "COMPLETED";
  const isCancelled = appt.kind === "CANCELLED";
  const isNoShow = appt.kind === "NO_SHOW" || appt.kind === "OVERDUE";
  const isWithinCutoff = withinCutoff(appt, now);
  const canCancel = isEditableScheduled && !hasMultipleCareSessions && isWithinCutoff;
  const canChange =
    isEditableScheduled && !hasMultipleCareSessions && canReschedule(appt, now);
  const cancelLock = hasMultipleCareSessions
    ? "Lịch hẹn có nhiều phiên khám, vui lòng liên hệ lễ tân để hủy."
    : isWithinCutoff
      ? undefined
      : `Chỉ hủy được trước giờ khám tối thiểu ${CUTOFF_HOURS} giờ`;
  const changeLock = hasMultipleCareSessions
    ? "Lịch hẹn có nhiều phiên khám, vui lòng liên hệ lễ tân để đổi lịch."
    : !isWithinCutoff
      ? `Chỉ đổi được trước giờ khám tối thiểu ${CUTOFF_HOURS} giờ`
      : `Lịch này đã đổi tối đa ${MAX_RESCHEDULE} lần`;

  return (
    <article className="patient-content-card rounded-2xl bg-white p-4 transition hover:-translate-y-0.5 hover:shadow-[0_12px_30px_rgba(28,79,132,0.14)] sm:p-5">
      <div className="grid gap-4 lg:grid-cols-[minmax(220px,1.05fr)_minmax(280px,1.3fr)_minmax(280px,480px)] lg:items-center">
        <div className="flex min-w-0 items-center gap-3 border-b border-slate-100 pb-3 lg:border-b-0 lg:border-r lg:pb-0 lg:pr-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#E5F1FC] to-[#D5E8F8] text-base font-extrabold text-[#0A5A84]">
            {appt.doctor.initials}
          </div>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-extrabold text-[#102B55]">
              {appt.doctor.name}
            </h3>
            <p className="mt-1 truncate text-[11px] font-semibold text-slate-600">
              {appt.doctor.specialty}
            </p>
            {appt.doctor.title && (
              <p className="mt-1 truncate text-[10px] text-slate-400">
                {appt.doctor.title}
              </p>
            )}
          </div>
        </div>

        <div className="grid gap-2 border-b border-slate-100 pb-3 text-xs text-[#16345E] sm:grid-cols-2 lg:border-b-0 lg:border-r lg:pb-0 lg:pr-4">
          <div className="min-w-0">
            <p className="flex items-center gap-2 font-bold">
              <Calendar className="h-4 w-4 shrink-0 text-[#0A5A84]" />
              <span className="truncate">{formatDate(start)}</span>
            </p>
            <p className="mt-2 flex items-center gap-2 font-bold">
              <Clock className="h-4 w-4 shrink-0 text-[#0A5A84]" />
              {formatTimeRange(start)}
              <span className="font-normal text-slate-400">(30 phút)</span>
            </p>
          </div>
          <div>
            <p className="flex items-center gap-2 font-bold">
              <MapPin className="h-4 w-4 shrink-0 text-[#0A5A84]" />
              {appt.room}
            </p>
            <p className="mt-2 text-[10px] text-slate-400">Mã lịch: {appt.code}</p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${statusBadge.className}`}
              >
                {statusBadge.label}
              </span>
              {appt.isLateCheckInWindow && (
                <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-amber-700">
                  Trễ hẹn - còn hạn check-in 15 phút
                </span>
              )}
              {appt.queue && (
                <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[10px] font-bold text-[#0A5A84]">
                  {appt.queue}
                </span>
              )}
            </div>
          </div>
        </div>

        <div
          className={
            isCompleted
              ? "grid w-full max-w-[480px] grid-cols-2 gap-2 xl:grid-cols-4 lg:justify-start [&>*]:w-full [&>*]:min-w-0"
              : isNoShow
                ? "flex w-full max-w-[300px] gap-2 justify-start"
                : isCancelled || !isEditableScheduled
                  ? "flex w-full max-w-[240px] justify-start"
                  : "grid w-full max-w-[350px] grid-cols-2 gap-2"
          }
        >
          {appt.kind === "CONFIRMED" && (
            <button
              type="button"
              onClick={() => onQr(appt)}
              className={`${BUTTON_CLASS} w-full bg-[#0A5A84] text-white hover:bg-[#08486B]`}
            >
              <QrCode className="h-3.5 w-3.5" />
              Mã Check-in
            </button>
          )}
          {isEditableScheduled && (
            <button
              type="button"
              disabled={!canChange}
              title={canChange ? undefined : changeLock}
              onClick={() => onReschedule(appt)}
              className={`${BUTTON_CLASS} w-full border border-blue-200 bg-blue-50 text-[#0A5A84] hover:bg-blue-100`}
            >
              <Calendar className="h-3.5 w-3.5" />
              Đổi lịch
            </button>
          )}
          {isCompleted && appt.consultationId && (
            <>
              <button
                type="button"
                onClick={() => onMedicalRecord(appt)}
                className={`${BUTTON_CLASS} w-full border border-blue-200 bg-white text-[#0A5A84] hover:bg-blue-50`}
              >
                <FileText className="h-3.5 w-3.5" />
                Hồ sơ bệnh án
              </button>
              <button
                type="button"
                onClick={() => onReview(appt)}
                className={`${BUTTON_CLASS} w-full ${appt.hasReview ? "border border-emerald-200 bg-emerald-50 text-emerald-700" : "bg-[#0A5A84] text-white hover:bg-[#08486B]"}`}
              >
                <Star className="h-3.5 w-3.5" />
                {appt.hasReview ? "Đã đánh giá" : "Đánh giá dịch vụ"}
              </button>
            </>
          )}
          {isCompleted && appt.invoiceId && (
            <Link
              href={`/hoa-don?invoiceId=${encodeURIComponent(appt.invoiceId)}`}
              className={`${BUTTON_CLASS} border border-blue-200 bg-blue-50 text-[#0A5A84] hover:bg-blue-100`}
            >
              Xem hóa đơn
            </Link>
          )}
          {isNoShow && (
            <Link
              href="/dat-lich"
              className={`${BUTTON_CLASS} w-full bg-[#0A5A84] text-white hover:bg-[#08486B]`}
            >
              Đặt lịch mới
            </Link>
          )}
          <button
            type="button"
            onClick={() => onDetail(appt)}
            className={`${BUTTON_CLASS} w-full border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`}
          >
            <Eye className="h-3.5 w-3.5" />
            Xem chi tiết
          </button>
          {isEditableScheduled && (
            <button
              type="button"
              disabled={!canCancel}
              title={cancelLock}
              onClick={() => onCancel(appt)}
              className={`${BUTTON_CLASS} w-full bg-red-50 text-red-600 hover:bg-red-100`}
            >
              <X className="h-3.5 w-3.5" />
              Hủy lịch
            </button>
          )}
        </div>
      </div>

      {isCancelled && (
        <div className="mt-3 flex items-center gap-2 border-t border-red-100 pt-3 text-[11px] text-red-600">
          <X className="h-3.5 w-3.5" />
          Lịch hẹn đã được hủy theo yêu cầu.
        </div>
      )}
      {isNoShow && (
        <div className="mt-3 border-t border-rose-100 pt-3 text-[11px] text-rose-700">
          {appt.queue
            ? "Lượt khám đã chuyển sang vắng mặt sau 3 lần gọi không có mặt. Nếu cần khám, vui lòng đặt lịch mới."
            : "Lịch hẹn đã quá thời hạn check-in 15 phút nên tự động bị bỏ qua và không thể check-in lại. Nếu cần khám, vui lòng đặt lịch mới."}
        </div>
      )}
    </article>
  );
}
