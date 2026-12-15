"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Calendar,
  Check,
  ClipboardList,
  Clock,
  Info,
  MapPin,
  PhoneCall,
  Ticket,
  X,
} from "@/components/layout/icons";
import {
  BOOKABLE_DAYS_AHEAD,
  formatClinicDateKey,
  formatClinicTime,
  formatClinicWeekdayShort,
  getClinicDateParts,
  hasRemainingBookableSlotsToday,
} from "@/lib/date/clinicDate";
import { APPOINTMENT_STATUS_BADGE, type Appointment } from "../data";
import {
  ApiRequestError,
  getAppointmentAvailability,
  type AvailabilitySlot,
} from "../services/appointmentsService";
import {
  CUTOFF_HOURS,
  dayText,
  fullText,
  MAX_RESCHEDULE,
  pad,
  startOf,
} from "./dateUtils";

/* ---------- Khung popup dùng chung ---------- */

export function Modal({
  title,
  subtitle,
  onClose,
  children,
  footer,
  wide,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/50 px-4 py-6 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className={`flex max-h-full w-full flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ${
          wide ? "max-w-2xl" : "max-w-md"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-3 border-b border-slate-100 px-6 py-4">
          <div className="leading-tight">
            <h3 className="text-lg font-extrabold text-slate-900">{title}</h3>
            {subtitle && (
              <p className="mt-1 text-xs text-slate-500">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            aria-label="Đóng"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </header>
        <div className="overflow-y-auto px-6 py-5">{children}</div>
        {footer && (
          <footer className="flex flex-wrap justify-end gap-3 border-t border-slate-100 bg-slate-50/60 px-6 py-4">
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
}

const btnGhost =
  "rounded-full border border-slate-200 bg-white px-5 py-2.5 text-xs font-bold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";
const btnPrimary =
  "rounded-full bg-[#0A5A84] px-6 py-2.5 text-xs font-bold text-white transition hover:bg-[#08486B] disabled:cursor-not-allowed disabled:bg-slate-300";

/* ---------- 1. Chi tiết lịch hẹn ---------- */

function InfoRow({
  icon,
  label,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-[#2B6CB0]">
        {icon}
      </span>
      <div className="min-w-0 leading-tight">
        <p className="text-[10px] font-bold uppercase text-slate-500">
          {label}
        </p>
        <div className="mt-1 text-sm font-bold text-slate-800">{children}</div>
      </div>
    </div>
  );
}

export function DetailModal({
  appt,
  now,
  onClose,
  onOpenMedicalRecord,
}: {
  appt: Appointment;
  now: Date;
  onClose: () => void;
  onOpenMedicalRecord?: (consultationId: string) => void;
}) {
  const start = startOf(appt, now);
  const statusBadge = APPOINTMENT_STATUS_BADGE[appt.kind];
  const changes = appt.rescheduleCount ?? 0;
  const isEditableScheduled =
    appt.kind === "CONFIRMED" || appt.kind === "FOLLOWUP";
  const isNoShow = appt.kind === "NO_SHOW" || appt.kind === "OVERDUE";
  const consultationId = appt.consultationId;
  const canViewMedicalRecord =
    appt.kind === "COMPLETED" &&
    Boolean(consultationId) &&
    Boolean(onOpenMedicalRecord);

  return (
    <Modal
      wide
      title="Thông tin chi tiết lịch hẹn"
      subtitle={`Mã phiếu #${appt.code} • Ngày đặt ${appt.bookedAt}`}
      onClose={onClose}
      footer={
        <>
          {canViewMedicalRecord && consultationId && onOpenMedicalRecord && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenMedicalRecord(consultationId);
              }}
              className={btnGhost}
            >
              Xem hồ sơ bệnh án
            </button>
          )}
          {isNoShow && (
            <Link href="/dat-lich" onClick={onClose} className={btnGhost}>
              Đặt lịch mới
            </Link>
          )}
          <button type="button" onClick={onClose} className={btnPrimary}>
            Đóng
          </button>
        </>
      }
    >
      <div className="flex items-center justify-between gap-3">
        <span
          className={`rounded-md px-2.5 py-1 text-[11px] font-bold ${statusBadge.className}`}
        >
          {statusBadge.label}
        </span>
        {appt.queue && (
          <span className="flex items-center gap-1.5 rounded-md border border-blue-100 bg-blue-50/70 px-2.5 py-1 text-[11px] font-bold text-[#0A5A84]">
            <Ticket className="h-3.5 w-3.5" />
            {appt.queue}
          </span>
        )}
      </div>

      <div className="mt-4 flex items-center gap-4 rounded-xl border border-blue-100 bg-blue-50/70 p-4">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#2B6CB0] to-[#0A5A84] text-lg font-extrabold text-white">
          {appt.doctor.initials}
        </span>
        <div className="leading-tight">
          <span className="inline-block rounded bg-white px-2 py-0.5 text-[10px] font-bold text-[#0A5A84]">
            {appt.doctor.specialty}
          </span>
          <p className="mt-1.5 text-base font-extrabold text-slate-900">
            {appt.doctor.name}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {appt.doctor.title}
          </p>
        </div>
      </div>

      <div className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200 px-4 py-4">
        <InfoRow icon={<Clock className="h-4 w-4" />} label="Thời gian khám">
          <span className="text-[#0A5A84]">{fullText(start)}</span>
        </InfoRow>
        <InfoRow icon={<MapPin className="h-4 w-4" />} label="Phòng khám">
          {appt.room}
        </InfoRow>
        <InfoRow
          icon={<ClipboardList className="h-4 w-4" />}
          label={appt.feeLabel.replace(/:$/, "")}
        >
          {appt.fee}
          {appt.fee !== "Chưa có" && " VNĐ"}{" "}
          <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
            {appt.feeNote}
          </span>
        </InfoRow>
        <InfoRow
          icon={<PhoneCall className="h-4 w-4" />}
          label="Số điện thoại liên hệ"
        >
          {appt.phone}
        </InfoRow>
        {isEditableScheduled && (
          <InfoRow
            icon={<Calendar className="h-4 w-4" />}
            label="Số lần đã đổi lịch"
          >
            {changes}/{MAX_RESCHEDULE} lần
          </InfoRow>
        )}
      </div>

      {appt.careSessionsSummary && appt.careSessionsSummary.length > 1 && (
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <p className="text-[11px] font-bold uppercase text-slate-600">
            Các phiên khám trong lịch hẹn ({appt.careSessionsSummary.length})
          </p>
          <div className="mt-2.5 space-y-2">
            {appt.careSessionsSummary.map((sessionItem, index) => {
              const sessionBadge = APPOINTMENT_STATUS_BADGE[sessionItem.kind];
              const sessionConsultationId = sessionItem.consultationId;
              return (
                <div
                  key={`${sessionItem.specialtyName}-${index}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-800">
                      {sessionItem.specialtyName} · {sessionItem.doctorName}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {sessionItem.room}
                      {sessionItem.queue ? ` · ${sessionItem.queue}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${sessionBadge.className}`}
                    >
                      {sessionBadge.label}
                    </span>
                    {sessionItem.kind === "COMPLETED" &&
                      sessionConsultationId &&
                      onOpenMedicalRecord && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenMedicalRecord(sessionConsultationId);
                          }}
                          className="text-[11px] font-bold text-[#0A5A84] hover:underline"
                        >
                          Hồ sơ
                        </button>
                      )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {appt.note && (
        <p className="mt-4 flex items-start gap-2.5 rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-3 text-xs text-slate-700">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#2B6CB0]" />
          <span>
            <b>{appt.note.label}</b> {appt.note.text}
          </span>
        </p>
      )}

      {isNoShow && (
        <p className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs leading-relaxed text-rose-700">
          {appt.queue
            ? "Lượt khám đã chuyển sang trạng thái vắng mặt sau 3 lần gọi vào phòng khám không có mặt. Nếu bạn vẫn cần khám, vui lòng đặt lịch hẹn mới."
            : "Lịch hẹn đã quá thời hạn check-in 15 phút kể từ giờ hẹn nên tự động chuyển sang trạng thái bị bỏ qua và không thể check-in lại. Nếu bạn vẫn cần khám, vui lòng đặt lịch hẹn mới."}
        </p>
      )}

      {isEditableScheduled && (
        <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
          Chính sách: đổi hoặc hủy lịch tối thiểu {CUTOFF_HOURS} giờ trước giờ
          khám; mỗi lịch đổi tối đa {MAX_RESCHEDULE} lần; hủy muộn không được
          hoàn tiền.
        </p>
      )}
    </Modal>
  );
}

export function QrModal({
  appt,
  now,
  onClose,
}: {
  appt: Appointment;
  now: Date;
  onClose: () => void;
}) {
  const start = startOf(appt, now);
  const [isCopied, setIsCopied] = useState(false);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(appt.code);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    } catch {
      setIsCopied(false);
    }
  };

  return (
    <Modal
      title="Phiếu Check-in tại quầy"
      subtitle="Xuất trình mã phiếu này cho lễ tân khi đến phòng khám"
      onClose={onClose}
      footer={
        <button type="button" onClick={onClose} className={btnPrimary}>
          Đóng
        </button>
      }
    >
      <div className="rounded-2xl border border-blue-100 bg-blue-50/70 p-6 text-center">
        <p className="text-[11px] font-bold uppercase tracking-wider text-[#0A5A84]">
          Mã phiếu đặt lịch
        </p>
        <p className="mt-2 select-all text-2xl font-extrabold tracking-wide text-slate-900">
          #{appt.code}
        </p>
        <button
          type="button"
          onClick={() => void handleCopyCode()}
          className="mt-4 rounded-full border border-[#0A5A84] bg-white px-4 py-1.5 text-xs font-bold text-[#0A5A84] transition hover:bg-blue-50"
        >
          {isCopied ? "Đã sao chép mã phiếu" : "Sao chép mã phiếu"}
        </button>
      </div>

      <dl className="mt-4 space-y-2 rounded-xl border border-blue-100 bg-blue-50/70 p-4 text-xs">
        <div className="flex justify-between gap-3">
          <dt className="text-slate-500">Bác sĩ</dt>
          <dd className="text-right font-bold text-slate-800">
            {appt.doctor.name}
          </dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-slate-500">Giờ khám</dt>
          <dd className="text-right font-bold text-[#0A5A84]">
            {fullText(start)}
          </dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-slate-500">Phòng</dt>
          <dd className="text-right font-bold text-slate-800">{appt.room}</dd>
        </div>
      </dl>

      <p className="mt-3 flex items-start gap-2 text-[11px] leading-relaxed text-slate-500">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2B6CB0]" />
        Vui lòng có mặt đúng giờ hẹn để làm thủ tục check-in tại quầy (trễ nhất
        15 phút kể từ giờ hẹn; quá hạn lịch sẽ tự động bị bỏ qua). Mang theo
        CCCD gắn chip và thẻ BHYT (nếu có).
      </p>
    </Modal>
  );
}

/* ---------- 3. Đổi lịch ---------- */

export function RescheduleModal({
  appt,
  now,
  onClose,
  onConfirm,
}: {
  appt: Appointment;
  now: Date;
  onClose: () => void;
  onConfirm: (newAppointmentSlotId: string) => Promise<void>;
}) {
  const current = startOf(appt, now);
  const bookableDaysSeed = `${formatClinicDateKey(now)}:${hasRemainingBookableSlotsToday(now) ? "TODAY" : "TOMORROW"}`;
  const days = useMemo(() => {
    const [datePart, mode] = bookableDaysSeed.split(":");
    const baseUtcMs =
      new Date(`${datePart}T00:00:00+07:00`).getTime() +
      (mode === "TOMORROW" ? 86_400_000 : 0);
    return Array.from(
      { length: BOOKABLE_DAYS_AHEAD },
      (_, index) => new Date(baseUtcMs + index * 86_400_000),
    );
  }, [bookableDaysSeed]);
  const [dayIndex, setDayIndex] = useState(0);
  const [availableSlots, setAvailableSlots] = useState<AvailabilitySlot[]>([]);
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [isLoadingSlots, setIsLoadingSlots] = useState(true);
  const [availabilityError, setAvailabilityError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const day = days[dayIndex] ?? days[0];
  const used = appt.rescheduleCount ?? 0;
  const dayQuery = formatClinicDateKey(day);
  const selectedSlot = availableSlots.find(
    (availableSlot) => availableSlot.id === selectedSlotId,
  );
  const newStart = selectedSlot ? new Date(selectedSlot.startsAt) : null;

  useEffect(() => {
    if (!appt.doctorId) {
      queueMicrotask(() => {
        setAvailableSlots([]);
        setSelectedSlotId(null);
        setAvailabilityError(
          "Không xác định được bác sĩ của lịch hẹn. Vui lòng liên hệ lễ tân để đổi lịch.",
        );
        setIsLoadingSlots(false);
      });
      return;
    }

    let isCurrent = true;
    const controller = new AbortController();
    queueMicrotask(() => {
      if (!isCurrent) return;
      setIsLoadingSlots(true);
      setAvailabilityError("");
      setSelectedSlotId(null);
    });

    getAppointmentAvailability(
      dayQuery,
      appt.doctorId,
      undefined,
      controller.signal,
    )
      .then((slots) => {
        if (!isCurrent) return;
        const currentMs = Date.now();
        setAvailableSlots(
          slots.filter((slot) => {
            const startsAtMs = new Date(slot.startsAt).getTime();
            const endsAtMs = new Date(slot.endsAt).getTime();
            return (
              slot.doctor.id === appt.doctorId &&
              slot.id !== appt.appointmentSlotId &&
              startsAtMs > currentMs &&
              endsAtMs - startsAtMs === 30 * 60_000
            );
          }),
        );
      })
      .catch((fetchError: unknown) => {
        if (isCurrent && !controller.signal.aborted) {
          setAvailableSlots([]);
          setAvailabilityError(
            fetchError instanceof Error
              ? fetchError.message
              : "Không thể tải khung giờ trống.",
          );
        }
      })
      .finally(() => {
        if (isCurrent) setIsLoadingSlots(false);
      });
    return () => {
      isCurrent = false;
      controller.abort();
    };
  }, [dayQuery, appt.doctorId, appt.appointmentSlotId, reloadKey]);

  const submit = async () => {
    if (!selectedSlot || !newStart || saving) return;
    setSaving(true);
    setError("");
    try {
      await onConfirm(selectedSlot.id);
    } catch (submitError: unknown) {
      if (submitError instanceof ApiRequestError && submitError.status === 409) {
        setSelectedSlotId(null);
        setReloadKey((key) => key + 1);
      }
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Không thể đổi lịch lúc này. Vui lòng thử lại.",
      );
      setSaving(false);
    }
  };

  return (
    <Modal
      wide
      title="Đổi lịch khám"
      subtitle={`Phiếu #${appt.code} • Còn ${MAX_RESCHEDULE - used}/${MAX_RESCHEDULE} lần đổi`}
      onClose={() => !saving && onClose()}
      footer={
        <>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className={btnGhost}
          >
            Hủy bỏ
          </button>
          <button
            type="button"
            disabled={!selectedSlot || saving}
            onClick={submit}
            className={btnPrimary}
          >
            {saving ? "Đang đổi lịch..." : "Xác nhận đổi lịch"}
          </button>
        </>
      }
    >
      {/* Lịch hiện tại */}
      <p className="text-[10px] font-bold uppercase text-slate-500">
        Lịch hiện tại
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#2B6CB0] to-[#0A5A84] text-sm font-extrabold text-white">
          {appt.doctor.initials}
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="text-sm font-extrabold text-slate-900">
            {appt.doctor.name}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {appt.doctor.specialty} • {appt.room}
          </p>
          <p className="mt-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700">
            <Clock className="h-3.5 w-3.5 text-[#2B6CB0]" />
            {fullText(current)}
          </p>
        </div>
      </div>

      <div className="my-4 flex items-center gap-3 text-[#2B6CB0]">
        <span className="h-px flex-1 bg-slate-200" />
        <ArrowRight className="h-4 w-4 rotate-90" />
        <span className="h-px flex-1 bg-slate-200" />
      </div>

      {/* Chọn lịch mới */}
      <p className="text-[10px] font-bold uppercase text-slate-500">
        Chọn lịch mới
      </p>
      <div className="mt-2 flex gap-2 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {days.map((d, i) => {
          const active = i === dayIndex;
          return (
            <button
              key={d.toISOString()}
              type="button"
              onClick={() => {
                setAvailableSlots([]);
                setSelectedSlotId(null);
                setAvailabilityError("");
                setIsLoadingSlots(true);
                setDayIndex(i);
              }}
              className={`flex w-[62px] shrink-0 flex-col items-center rounded-xl border py-2.5 transition ${
                active
                  ? "border-[#2B6CB0] bg-[#2B6CB0] text-white shadow-md"
                  : "border-slate-200 bg-white text-slate-700 hover:border-[#2B6CB0]"
              }`}
            >
              <span
                className={`text-[10px] font-bold ${active ? "text-white/80" : "text-slate-400"}`}
              >
                {formatClinicWeekdayShort(d)}
              </span>
              <span className="text-xl font-extrabold leading-tight">
                {getClinicDateParts(d).day}
              </span>
              <span
                className={`text-[10px] ${active ? "text-white/80" : "text-slate-400"}`}
              >
                {pad(getClinicDateParts(d).day)}/{pad(getClinicDateParts(d).month)}
              </span>
            </button>
          );
        })}
      </div>

      {isLoadingSlots ? (
        <p className="mt-4 text-xs text-slate-500">
          Đang tải khung giờ trống...
        </p>
      ) : availabilityError ? (
        <p role="alert" className="mt-4 text-xs text-red-600">
          {availabilityError}
        </p>
      ) : availableSlots.length === 0 ? (
        <p className="mt-4 text-xs text-slate-500">
          Bác sĩ chưa có khung giờ trống trong ngày này.
        </p>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {availableSlots.map((availableSlot) => {
            const slotStart = new Date(availableSlot.startsAt);
            const slotEnd = new Date(availableSlot.endsAt);
            const isSelected = selectedSlotId === availableSlot.id;
            return (
              <button
                key={availableSlot.id}
                type="button"
                onClick={() => setSelectedSlotId(availableSlot.id)}
                className={`rounded-xl border px-2 py-2 text-center transition ${
                  isSelected
                    ? "border-[#2B6CB0] bg-blue-50 ring-2 ring-[#2B6CB0]/40"
                    : "border-slate-200 bg-white hover:border-[#2B6CB0]"
                }`}
              >
                <span className="block text-xs font-bold text-slate-800">
                  {`${formatClinicTime(slotStart)} - ${formatClinicTime(slotEnd)}`}
                </span>
                <span className="mt-0.5 block text-[10px] font-bold text-emerald-600">
                  {isSelected ? "Đang chọn" : "Còn trống"}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div
        className={`mt-5 rounded-xl border px-4 py-3 text-xs ${
          newStart
            ? "border-emerald-200 bg-emerald-50 text-emerald-800"
            : "border-slate-200 bg-slate-50 text-slate-500"
        }`}
      >
        {newStart ? (
          <span className="flex items-center gap-2">
            <Check className="h-4 w-4 shrink-0" />
            Lịch mới:{" "}
            <b>{formatClinicTime(newStart)}</b>, {dayText(newStart)}
          </span>
        ) : (
          "Vui lòng chọn ngày và khung giờ mới."
        )}
      </div>

      <p className="mt-3 flex items-start gap-2 text-[11px] leading-relaxed text-slate-500">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2B6CB0]" />
        Yêu cầu đổi lịch cần được thực hiện ít nhất {CUTOFF_HOURS} giờ trước giờ
        khám ban đầu. Khung giờ cũ được giải phóng sau khi đổi lịch thành công.
      </p>

      {error && (
        <p
          role="alert"
          className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600"
        >
          {error}
        </p>
      )}
    </Modal>
  );
}

/* ---------- 4. Xác nhận hủy lịch ---------- */

export function CancelModal({
  appt,
  now,
  onClose,
  onConfirm,
}: {
  appt: Appointment;
  now: Date;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const start = startOf(appt, now);

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      await onConfirm();
    } catch (cancelError: unknown) {
      setError(
        cancelError instanceof Error
          ? cancelError.message
          : "Không thể hủy lịch lúc này. Vui lòng thử lại.",
      );
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Xác nhận hủy lịch khám"
      onClose={() => !busy && onClose()}
      footer={
        <>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className={btnGhost}
          >
            Giữ lịch
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={submit}
            className="rounded-full bg-red-600 px-6 py-2.5 text-xs font-bold text-white transition hover:bg-red-700 disabled:bg-slate-300"
          >
            {busy ? "Đang hủy..." : "Xác nhận hủy"}
          </button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-slate-600">
        Bạn sắp hủy phiếu <b>#{appt.code}</b> với <b>{appt.doctor.name}</b> lúc{" "}
        <b>{fullText(start)}</b>. Khung giờ sẽ được giải phóng và không thể hoàn
        tác.
      </p>
      <p className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-slate-700">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
        Hủy muộn có thể không được hoàn tiền theo chính sách của phòng khám.
      </p>
      {error && (
        <p
          role="alert"
          className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600"
        >
          {error}
        </p>
      )}
    </Modal>
  );
}
