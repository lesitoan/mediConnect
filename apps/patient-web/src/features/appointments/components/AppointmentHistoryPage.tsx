"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart,
  Calendar,
  CalendarCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Clock,
  History,
  Plus,
  Search,
  Star,
  Stethoscope,
  X,
} from "@/components/layout/icons";
import PatientBreadcrumb from "@/components/layout/PatientBreadcrumb";
import { useAuth } from "@/features/auth/useAuth";
import ReviewForm from "@/features/reviews/components/ReviewForm";
import VisitSummaryCard from "@/features/reviews/components/VisitSummaryCard";
import { getVisit } from "@/features/reviews/data";
import {
  getReview,
  type ReviewDetails,
} from "@/features/reviews/services/reviewsService";
import {
  getMyConsultation,
  type ConsultationMedicalRecord,
} from "@/features/medical-records/services/medicalRecordsService";
import {
  APPOINTMENT_STATUS_BADGE,
  IN_CLINIC_APPOINTMENT_KINDS,
  type Appointment,
} from "../data";
import {
  ApiRequestError,
  cancelAppointment,
  getMyAppointments,
  getMyScheduleProposals,
  rescheduleAppointment,
  respondToScheduleProposal,
  type ScheduleProposal,
} from "../services/appointmentsService";
import AppointmentHistoryCard from "./AppointmentHistoryCard";
import ConsultationRecordModal from "./ConsultationRecordModal";
import {
  CancelModal,
  DetailModal,
  QrModal,
  RescheduleModal,
} from "./AppointmentModals";
import {
  CHECK_IN_GRACE_MS,
  CLINIC_TIME_ZONE,
  getClinicDateParts,
} from "@/lib/date/clinicDate";
import { startOf } from "./dateUtils";

type Tab = "upcoming" | "history";
type Range = "all" | "30" | "90" | "180";

const selectCls =
  "rounded-full border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 outline-none transition focus:border-[#2B6CB0] focus:ring-2 focus:ring-[#2B6CB0]/20";

const ACTIVE_POLL_INTERVAL_MS = 15_000;
const CLOCK_TICK_INTERVAL_MS = 30_000;

function appointmentDate(appointment: Appointment) {
  return appointment.startsAt ? new Date(appointment.startsAt) : null;
}

function monthKey(date: Date) {
  const { year, month } = getClinicDateParts(date);
  return `${year}-${String(month).padStart(2, "0")}`;
}

function monthLabel(date: Date) {
  return new Intl.DateTimeFormat("vi-VN", {
    month: "long",
    year: "numeric",
    timeZone: CLINIC_TIME_ZONE,
  }).format(date);
}

function compactDate(date: Date | null) {
  if (!date) return "Chưa xác định";
  return new Intl.DateTimeFormat("vi-VN", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: CLINIC_TIME_ZONE,
  }).format(date);
}

function resolveDisplayAppointment(
  appointment: Appointment,
  now: Date,
): Appointment {
  if (appointment.kind !== "CONFIRMED" && appointment.kind !== "FOLLOWUP") {
    return appointment;
  }
  const startMs = startOf(appointment, now).getTime();
  const nowMs = now.getTime();
  if (nowMs > startMs + CHECK_IN_GRACE_MS) {
    return {
      ...appointment,
      kind: "NO_SHOW",
      isLateCheckInWindow: false,
    };
  }
  return {
    ...appointment,
    isLateCheckInWindow: nowMs > startMs,
  };
}

function isUpcomingAppointment(appointment: Appointment, now: Date): boolean {
  if (IN_CLINIC_APPOINTMENT_KINDS.has(appointment.kind)) {
    return true;
  }
  if (appointment.kind === "PENDING_RESOLUTION") {
    return true;
  }
  return (
    (appointment.kind === "CONFIRMED" || appointment.kind === "FOLLOWUP") &&
    now.getTime() <= startOf(appointment, now).getTime() + CHECK_IN_GRACE_MS
  );
}

export default function AppointmentHistoryPage() {
  const { user, ready } = useAuth();

  // `now` chỉ có sau khi mount để tránh lệch hydration
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setNow(new Date()));
    return () => cancelAnimationFrame(frame);
  }, []);

  const [items, setItems] = useState<Appointment[]>([]);
  const [scheduleProposals, setScheduleProposals] = useState<
    ScheduleProposal[]
  >([]);
  const [respondingProposalId, setRespondingProposalId] = useState<
    string | null
  >(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [tab, setTab] = useState<Tab>("upcoming");
  const [query, setQuery] = useState("");
  const [range, setRange] = useState<Range>("all");
  const [specialty, setSpecialty] = useState("all");
  const [calendarMonth, setCalendarMonth] = useState(() => new Date());

  useEffect(() => {
    if (!ready || !user) return;
    let isCurrent = true;
    Promise.allSettled([getMyAppointments(), getMyScheduleProposals()])
      .then(([appointmentsResult, proposalsResult]) => {
        if (!isCurrent) return;
        if (appointmentsResult.status === "rejected") {
          const error: unknown = appointmentsResult.reason;
          if (error instanceof ApiRequestError && error.status === 401) {
            setLoadError("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
          } else {
            setLoadError(
              error instanceof Error
                ? error.message
                : "Không thể tải lịch hẹn. Vui lòng thử lại.",
            );
          }
          return;
        }
        setItems(appointmentsResult.value);
        setLoadError(null);
        if (proposalsResult.status === "fulfilled") {
          setScheduleProposals(proposalsResult.value);
        }
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [ready, user, reloadKey]);

  const displayItems = useMemo(
    () => (now ? items.map((item) => resolveDisplayAppointment(item, now)) : items),
    [items, now],
  );

  const hasActiveLiveVisit = useMemo(
    () =>
      displayItems.some((item) => {
        if (
          IN_CLINIC_APPOINTMENT_KINDS.has(item.kind) ||
          item.kind === "WAITING_PAYMENT"
        ) {
          return true;
        }
        if (
          now &&
          (item.kind === "CONFIRMED" || item.kind === "FOLLOWUP")
        ) {
          const deltaMs = startOf(item, now).getTime() - now.getTime();
          return deltaMs <= 30 * 60_000 && deltaMs >= -CHECK_IN_GRACE_MS;
        }
        return false;
      }),
    [displayItems, now],
  );

  const hasScheduledAppointment = useMemo(
    () =>
      displayItems.some(
        (item) => item.kind === "CONFIRMED" || item.kind === "FOLLOWUP",
      ),
    [displayItems],
  );

  useEffect(() => {
    if (!ready || !user || !hasScheduledAppointment || hasActiveLiveVisit) {
      return;
    }
    const interval = setInterval(() => {
      if (!document.hidden) {
        setNow(new Date());
      }
    }, CLOCK_TICK_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [ready, user, hasScheduledAppointment, hasActiveLiveVisit]);

  useEffect(() => {
    if (!ready || !user || !hasActiveLiveVisit) return;
    let isCurrent = true;
    const interval = setInterval(() => {
      if (document.hidden) return;
      void getMyAppointments()
        .then((appointments) => {
          if (isCurrent) {
            setItems(appointments);
            setNow(new Date());
          }
        })
        .catch(() => undefined);
    }, ACTIVE_POLL_INTERVAL_MS);
    return () => {
      isCurrent = false;
      clearInterval(interval);
    };
  }, [ready, user, hasActiveLiveVisit]);

  const reloadAppointments = () => {
    setIsLoading(true);
    setLoadError(null);
    setReloadKey((key) => key + 1);
  };

  // Popup (lưu mã phiếu để luôn lấy dữ liệu mới nhất trong `items`)
  const [detailCode, setDetailCode] = useState<string | null>(null);
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [rescheduleCode, setRescheduleCode] = useState<string | null>(null);
  const [cancelCode, setCancelCode] = useState<string | null>(null);
  const [reviewCode, setReviewCode] = useState<string | null>(null);
  const [reviewConsultationId, setReviewConsultationId] = useState<
    string | null
  >(null);
  const [reviewVisit, setReviewVisit] =
    useState<Awaited<ReturnType<typeof getVisit>>>(null);
  const [reviewDetails, setReviewDetails] = useState<ReviewDetails | null>(
    null,
  );
  const [isReviewEditing, setIsReviewEditing] = useState(false);
  const [isReviewLoading, setIsReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [medicalRecordId, setMedicalRecordId] = useState<string | null>(null);
  const [medicalRecord, setMedicalRecord] =
    useState<ConsultationMedicalRecord | null>(null);
  const [isMedicalRecordLoading, setIsMedicalRecordLoading] = useState(false);
  const [medicalRecordError, setMedicalRecordError] = useState<string | null>(
    null,
  );

  useEffect(() => {
    if (!medicalRecordId) return;
    let isCurrent = true;
    queueMicrotask(() => {
      if (!isCurrent) return;
      setMedicalRecord(null);
      setMedicalRecordError(null);
      setIsMedicalRecordLoading(true);
    });
    getMyConsultation(medicalRecordId)
      .then((record) => {
        if (isCurrent) setMedicalRecord(record);
      })
      .catch((error: unknown) => {
        if (isCurrent) {
          setMedicalRecordError(
            error instanceof Error
              ? error.message
              : "Không thể tải hồ sơ bệnh án.",
          );
        }
      })
      .finally(() => {
        if (isCurrent) setIsMedicalRecordLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [medicalRecordId]);

  useEffect(() => {
    if (!reviewCode) {
      return;
    }

    let isCurrent = true;
    getVisit(reviewCode, reviewConsultationId ?? undefined)
      .then(async (visit) => {
        if (isCurrent) setReviewVisit(visit);
        if (visit?.alreadyReviewed && visit.consultationId) {
          const details = await getReview(visit.consultationId);
          if (!details) throw new Error("Không tìm thấy chi tiết đánh giá.");
          if (isCurrent) setReviewDetails(details);
        }
      })
      .catch((error: unknown) => {
        if (isCurrent) {
          setReviewVisit(null);
          setReviewError(
            error instanceof Error
              ? error.message
              : "Không thể tải thông tin phiên khám.",
          );
        }
      })
      .finally(() => {
        if (isCurrent) setIsReviewLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [reviewCode, reviewConsultationId]);

  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flash = (text: string) => {
    setNotice(text);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 4000);
  };

  const find = (code: string | null) =>
    displayItems.find((i) => i.code === code) ?? null;
  const detail = find(detailCode);
  const qr = find(qrCode);
  const reschedule = find(rescheduleCode);
  const cancel = find(cancelCode);

  const specialties = useMemo(
    () => Array.from(new Set(displayItems.map((item) => item.doctor.specialty))),
    [displayItems],
  );

  const upcomingCount = now
    ? displayItems.filter((appointment) =>
      isUpcomingAppointment(appointment, now),
    ).length
    : 0;
  const historyCount = displayItems.length - upcomingCount;

  const list = useMemo(() => {
    if (!now || tab !== "upcoming") return [];
    const q = query.trim().toLowerCase();
    return displayItems
      .filter((appointment) => isUpcomingAppointment(appointment, now))
      .filter((i) => specialty === "all" || i.doctor.specialty === specialty)
      .filter(
        (i) =>
          !q ||
          i.doctor.name.toLowerCase().includes(q) ||
          i.doctor.specialty.toLowerCase().includes(q) ||
          i.code.toLowerCase().includes(q),
      )
      .filter(
        (i) => range === "all" || Math.abs(i.daysFromNow) <= Number(range),
      )
      .sort((a, b) => startOf(a, now).getTime() - startOf(b, now).getTime());
  }, [displayItems, now, tab, query, range, specialty]);

  const history = useMemo<Appointment[]>(() => {
    if (tab !== "history") return [];
    const q = query.trim().toLowerCase();
    return displayItems
      .filter(
        (a) =>
          now !== null &&
          !isUpcomingAppointment(a, now) &&
          (specialty === "all" || a.doctor.specialty === specialty) &&
          (!q ||
            a.doctor.name.toLowerCase().includes(q) ||
            a.doctor.specialty.toLowerCase().includes(q) ||
            a.code.toLowerCase().includes(q)),
      )
      .filter(
        (appointment) =>
          range === "all" || Math.abs(appointment.daysFromNow) <= Number(range),
      )
      .sort((a, b) => startOf(b, now!).getTime() - startOf(a, now!).getTime());
  }, [tab, displayItems, query, range, specialty, now]);

  const confirmCancel = async () => {
    if (!cancel?.id) return;
    await cancelAppointment(cancel.id);
    setCancelCode(null);
    reloadAppointments();
    flash(`Đã hủy lịch khám #${cancel.code} thành công.`);
  };

  const confirmReschedule = async (newAppointmentSlotId: string) => {
    if (!reschedule?.id) return;
    await rescheduleAppointment(reschedule.id, newAppointmentSlotId);
    setRescheduleCode(null);
    reloadAppointments();
    flash(`Đã đổi lịch khám #${reschedule.code} thành công.`);
  };

  const respondToProposal = async (
    proposal: ScheduleProposal,
    decision: "ACCEPT" | "REJECT",
  ) => {
    setRespondingProposalId(proposal.id);
    try {
      await respondToScheduleProposal(proposal.id, decision);
      flash(
        decision === "ACCEPT"
          ? "Đã xác nhận phương án xử lý lịch hẹn."
          : "Đã từ chối phương án; phòng khám sẽ gửi đề xuất khác.",
      );
      reloadAppointments();
    } catch (error) {
      flash(
        error instanceof Error
          ? error.message
          : "Không thể phản hồi phương án lịch hẹn.",
      );
    } finally {
      setRespondingProposalId(null);
    }
  };

  const hasActiveFilter =
    query.trim().length > 0 || range !== "all" || specialty !== "all";
  const resetFilters = () => {
    setQuery("");
    setRange("all");
    setSpecialty("all");
  };
  const isEmptyResult =
    tab === "upcoming" ? list.length === 0 : history.length === 0;
  const historyGroups = useMemo(() => {
    const groups = new Map<string, Appointment[]>();
    for (const appointment of history) {
      const date = appointmentDate(appointment);
      const key = date ? monthKey(date) : "unknown";
      groups.set(key, [...(groups.get(key) ?? []), appointment]);
    }
    return Array.from(groups.entries()).sort(([a], [b]) => b.localeCompare(a));
  }, [history]);

  const calendarDays = useMemo(() => {
    const firstDay = new Date(
      calendarMonth.getFullYear(),
      calendarMonth.getMonth(),
      1,
    );
    const offset = (firstDay.getDay() + 6) % 7;
    const daysInMonth = new Date(
      calendarMonth.getFullYear(),
      calendarMonth.getMonth() + 1,
      0,
    ).getDate();
    return Array.from(
      { length: Math.ceil((offset + daysInMonth) / 7) * 7 },
      (_, index) => {
        const day = index - offset + 1;
        return day > 0 && day <= daysInMonth ? day : null;
      },
    );
  }, [calendarMonth]);

  const calendarAppointmentDays = useMemo(() => {
    const calendarParts = getClinicDateParts(calendarMonth);
    return new Set(
      displayItems
        .map(appointmentDate)
        .filter((date): date is Date => date !== null)
        .map((date) => getClinicDateParts(date))
        .filter(
          (parts) =>
            parts.year === calendarParts.year &&
            parts.month === calendarParts.month,
        )
        .map((parts) => parts.day),
    );
  }, [calendarMonth, displayItems]);

  const historyStats = [
    {
      label: "Tổng lịch hẹn",
      count: displayItems.length,
      color: "bg-[#F0F6FD]",
      icon: Calendar,
    },
    {
      label: "Đã hoàn thành",
      count: displayItems.filter((item) => item.kind === "COMPLETED").length,
      color: "bg-emerald-50",
      icon: Check,
    },
    {
      label: "Đã hủy",
      count: displayItems.filter((item) => item.kind === "CANCELLED").length,
      color: "bg-rose-50",
      icon: X,
    },
    {
      label: "Sắp tới",
      count: upcomingCount,
      color: "bg-[#F0F6FD]",
      icon: Clock,
    },
  ] as const;

  if (!ready) return <div className="min-h-[70vh]" aria-hidden="true" />;

  if (!user) {
    return (
      <section className="patient-page flex items-center justify-center px-4 py-16">
        <div className="patient-page-panel w-full max-w-lg p-8 text-center sm:p-10">
          <h1 className="patient-section-title">
            Vui lòng đăng nhập
          </h1>
          <p className="mt-3 text-sm text-slate-600">
            Bạn cần đăng nhập để xem lịch sử khám bệnh và quản lý lịch hẹn.
          </p>
          <Link
            href="/login?next=%2Flich-su-lich-hen"
            className="mt-6 inline-flex rounded-full bg-[#0A5A84] px-7 py-3 text-sm font-bold text-white transition hover:bg-[#08486B]"
          >
            Đăng nhập
          </Link>
        </div>
      </section>
    );
  }

  const card = (a: Appointment) =>
    now && (
      <AppointmentHistoryCard
        key={a.code}
        appt={a}
        now={now}
        onDetail={(x) => setDetailCode(x.code)}
        onQr={(x) => setQrCode(x.code)}
        onReschedule={(x) => setRescheduleCode(x.code)}
        onCancel={(x) => setCancelCode(x.code)}
        onReview={(x) => {
          setReviewVisit(null);
          setReviewDetails(null);
          setIsReviewEditing(false);
          setIsReviewLoading(true);
          setReviewError(null);
          setReviewConsultationId(x.consultationId ?? null);
          setReviewCode(x.code);
        }}
        onMedicalRecord={(x) => {
          if (!x.consultationId) return;
          setMedicalRecordId(x.consultationId);
        }}
      />
    );

  return (
    <section className="patient-page">
      <PatientBreadcrumb currentPage="appointments" />
      <div className="patient-page-container pb-16 pt-5">
        {/* Tiêu đề */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="patient-page-title flex flex-wrap items-center gap-3">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#DCEEFF] text-[#0A5A84] shadow-sm">
                <Calendar className="h-7 w-7" />
              </span>
              {tab === "upcoming" ? "Lịch khám sắp tới" : "Lịch sử lịch hẹn"}
            </h1>
            <p className="patient-page-description">
              <b className="text-[#0A5A84]">Chính sách lịch hẹn:</b>{" "}
              Đổi hoặc hủy lịch trước tối thiểu 2 giờ. Vui lòng check-in đúng
              giờ hẹn (trễ nhất 15 phút); quá thời hạn này lịch hẹn sẽ tự động
              bị bỏ qua và không thể check-in lại.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/dat-lich"
              className="inline-flex items-center gap-2 rounded-full bg-[#0A5A84] px-5 py-3 text-sm font-bold text-white shadow transition hover:bg-[#08486B]"
            >
              <Plus className="h-4 w-4" />
              Đặt lịch khám mới
            </Link>
          </div>
        </div>

        {notice && (
          <p
            role="status"
            className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-700"
          >
            <Check className="h-4 w-4" />
            {notice}
          </p>
        )}

        {scheduleProposals.length > 0 && (
          <section
            aria-labelledby="schedule-proposals-heading"
            className="mt-6 space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 sm:p-5"
          >
            <div>
              <h2
                id="schedule-proposals-heading"
                className="text-base font-extrabold text-slate-900"
              >
                Phương án lịch hẹn cần xác nhận
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                Lịch nghỉ của bác sĩ chỉ được duyệt sau khi bạn phản hồi từng
                phương án.
              </p>
            </div>
            {scheduleProposals.map((proposal) => {
              const reassignment = proposal.reassignments[0];
              const replacementSlot = reassignment?.toSlot;
              const startsAt = replacementSlot?.startsAt;
              const replacementDoctor = replacementSlot?.doctorSchedule.doctor;
              const originalSlot = proposal.careSession.appointmentSlot;
              const dateTime = startsAt
                ? new Intl.DateTimeFormat("vi-VN", {
                  dateStyle: "full",
                  timeStyle: "short",
                  timeZone: "Asia/Ho_Chi_Minh",
                }).format(new Date(startsAt))
                : null;
              return (
                <article
                  key={proposal.id}
                  className="rounded-xl border border-amber-200 bg-white p-4"
                >
                  <p className="text-sm font-bold text-slate-900">
                    Lịch hẹn #{proposal.careSession.appointment.appointmentCode}
                  </p>
                  {proposal.resolution === "CANCELLED" ? (
                    <p className="mt-1 text-sm text-slate-700">
                      Phòng khám đề xuất hủy lịch này.
                    </p>
                  ) : (
                    <div className="mt-1 text-sm text-slate-700">
                      <p>
                        Phòng khám đề xuất {dateTime ?? "đổi lịch"} với{" "}
                        {replacementDoctor?.user.fullName ?? "bác sĩ thay thế"}.
                      </p>
                      {replacementDoctor?.specialty.name && (
                        <p className="text-xs text-slate-500">
                          {replacementDoctor.specialty.name}
                        </p>
                      )}
                    </div>
                  )}
                  {originalSlot && (
                    <p className="mt-1 text-xs text-slate-500">
                      Lịch cũ:{" "}
                      {new Intl.DateTimeFormat("vi-VN", {
                        dateStyle: "short",
                        timeStyle: "short",
                        timeZone: "Asia/Ho_Chi_Minh",
                      }).format(new Date(originalSlot.startsAt))}
                    </p>
                  )}
                  {proposal.reason && (
                    <p className="mt-2 text-xs text-slate-600">
                      Ghi chú: {proposal.reason}
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void respondToProposal(proposal, "ACCEPT")}
                      disabled={respondingProposalId === proposal.id}
                      className="rounded-full bg-[#0A5A84] px-4 py-2 text-xs font-bold text-white disabled:opacity-60"
                    >
                      {proposal.resolution === "CANCELLED"
                        ? "Xác nhận hủy lịch"
                        : "Đồng ý phương án"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void respondToProposal(proposal, "REJECT")}
                      disabled={respondingProposalId === proposal.id}
                      className="rounded-full border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 disabled:opacity-60"
                    >
                      Từ chối phương án
                    </button>
                  </div>
                </article>
              );
            })}
          </section>
        )}

        {/* Tab + bộ lọc */}
        <div className="mt-6 flex flex-col gap-3">
          <div className="flex rounded-2xl bg-blue-100/70 p-1.5" role="tablist">
            {(
              [
                {
                  key: "upcoming",
                  label: "Lịch khám sắp tới",
                  count: upcomingCount,
                  icon: CalendarCheck,
                },
                {
                  key: "history",
                  label: "Lịch sử lịch hẹn",
                  count: historyCount,
                  icon: History,
                },
              ] as const
            ).map(({ key, label, count, icon: Ico }) => {
              const active = tab === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(key)}
                  className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${active
                    ? "bg-[#0A5A84] text-white shadow"
                    : "text-slate-600 hover:text-[#0A5A84]"
                    }`}
                >
                  <Ico className="h-4 w-4" />
                  {label}
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] ${active
                      ? "bg-white text-[#0A5A84]"
                      : "bg-white/80 text-slate-600"
                      }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4 space-y-5">
          {!now || isLoading ? (
            <div className="h-64 animate-pulse rounded-2xl bg-white/70" />
          ) : loadError ? (
            <div className="rounded-2xl bg-white px-6 py-12 text-center shadow-[0_6px_24px_rgba(10,90,132,0.08)]">
              <p role="alert" className="text-sm font-bold text-red-700">
                {loadError}
              </p>
              <div className="mt-5 flex justify-center gap-3">
                <button
                  type="button"
                  onClick={reloadAppointments}
                  className="rounded-full bg-[#0A5A84] px-6 py-2.5 text-xs font-bold text-white"
                >
                  Tải lại
                </button>
                {loadError.includes("đăng nhập lại") && (
                  <Link
                    href="/login"
                    className="rounded-full border border-slate-200 px-6 py-2.5 text-xs font-bold text-slate-700"
                  >
                    Đăng nhập
                  </Link>
                )}
              </div>
            </div>
          ) : (
            <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2.3fr)_minmax(250px,0.7fr)]">
              <div className="flex min-w-0 flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-[#DCECF8] bg-white p-3 shadow-[0_4px_14px_rgba(28,79,132,0.06)]">
                  <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2.5 focus-within:border-[#2B6CB0] focus-within:ring-2 focus-within:ring-[#2B6CB0]/20">
                    <Search className="h-4 w-4 text-slate-400" />
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Tìm BS, chuyên khoa, mã phiếu..."
                      aria-label="Tìm kiếm lịch hẹn"
                      className="min-w-0 flex-1 bg-transparent text-xs text-slate-800 outline-none placeholder:text-slate-400"
                    />
                  </div>
                  <select
                    aria-label="Lọc theo thời gian"
                    value={range}
                    onChange={(e) => setRange(e.target.value as Range)}
                    className={selectCls}
                  >
                    <option value="all">Thời gian: Tất cả</option>
                    <option value="30">30 ngày</option>
                    <option value="90">3 tháng</option>
                    <option value="180">6 tháng</option>
                  </select>
                  <select
                    aria-label="Lọc theo chuyên khoa"
                    value={specialty}
                    onChange={(e) => setSpecialty(e.target.value)}
                    className={selectCls}
                  >
                    <option value="all">Khoa: Tất cả chuyên khoa</option>
                    {specialties.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  {hasActiveFilter && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="rounded-full border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-100"
                    >
                      Xóa bộ lọc
                    </button>
                  )}
                </div>

                {isEmptyResult ? (
                  <div className="flex min-h-64 flex-col items-center justify-center rounded-2xl border border-[#DCECF8] bg-white px-6 py-12 text-center shadow-[0_6px_20px_rgba(28,79,132,0.05)]">
                    <p className="text-sm font-bold text-slate-800">
                      {hasActiveFilter
                        ? "Không tìm thấy lịch hẹn phù hợp với bộ lọc"
                        : tab === "upcoming"
                          ? "Bạn chưa có lịch khám sắp tới"
                          : "Bạn chưa có lịch sử lịch hẹn"}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {hasActiveFilter
                        ? "Thử xóa bộ lọc hoặc thay đổi từ khóa tìm kiếm."
                        : "Đặt một lịch khám mới để bắt đầu theo dõi tại MediConnect."}
                    </p>
                    <div className="mt-5 flex flex-wrap justify-center gap-3">
                      {hasActiveFilter && (
                        <button
                          type="button"
                          onClick={resetFilters}
                          className="rounded-full border border-slate-200 bg-white px-6 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
                        >
                          Xóa bộ lọc
                        </button>
                      )}
                    </div>
                  </div>
                ) : tab === "upcoming" ? (
                  <div className="space-y-3 rounded-2xl border border-[#DCECF8] bg-white p-3 shadow-[0_6px_20px_rgba(28,79,132,0.05)]">
                    {list.map((appointment) => card(appointment))}
                  </div>
                ) : (
                  <div className="overflow-x-hidden rounded-2xl border border-[#DCECF8] bg-white shadow-[0_6px_20px_rgba(28,79,132,0.05)]">
                    {historyGroups.map(([groupKey, appointments]) => {
                      const groupDate = appointmentDate(appointments[0]);
                      return (
                        <section
                          key={groupKey}
                          className="overflow-hidden border-b border-[#DCECF8] last:border-b-0"
                        >
                          <div className="flex items-center justify-between bg-[#EAF4FE] px-4 py-3">
                            <h2 className="flex items-center gap-2 text-sm font-extrabold capitalize text-[#16345E]">
                              <Calendar className="h-4 w-4 text-[#0879AA]" />
                              {groupDate
                                ? monthLabel(groupDate)
                                : "Lịch hẹn khác"}
                            </h2>
                            <span className="text-xs font-bold text-[#16345E]">
                              {appointments.length} lịch hẹn
                            </span>
                          </div>
                          <div className="divide-y divide-[#EAF1F7]">
                            {appointments.map((appointment) => {
                              const date = appointmentDate(appointment);
                              const status =
                                APPOINTMENT_STATUS_BADGE[appointment.kind];
                              return (
                                <article
                                  key={appointment.code}
                                  className="grid gap-3 px-4 py-3 transition hover:bg-[#F8FCFF] md:grid-cols-[minmax(200px,1.2fr)_minmax(170px,0.9fr)_minmax(180px,1fr)_minmax(280px,auto)] md:items-center"
                                >
                                  <div className="flex min-w-0 items-center gap-3">
                                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF5FD] text-[#0879AA]">
                                      <Stethoscope className="h-4 w-4" />
                                    </span>
                                    <div className="min-w-0">
                                      <p className="truncate text-xs font-extrabold text-[#16345E]">
                                        {appointment.doctor.specialty}
                                      </p>
                                      <p className="truncate text-[11px] text-slate-500">
                                        {appointment.doctor.name}
                                      </p>
                                    </div>
                                  </div>
                                  <div className="flex min-w-0 items-center gap-2 text-[11px] text-slate-600">
                                    <Calendar className="h-4 w-4 shrink-0 text-[#0879AA]" />
                                    <span className="whitespace-nowrap">
                                      {compactDate(date)}
                                    </span>
                                  </div>
                                  <div className="flex min-w-0 items-center gap-2 text-[11px] text-slate-600">
                                    <Clock className="h-4 w-4 shrink-0 text-[#0879AA]" />
                                    <span className="whitespace-nowrap">
                                      {appointment.time} · {appointment.room}
                                    </span>
                                  </div>
                                  <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
                                    <span
                                      className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${status.className}`}
                                    >
                                      {status.label}
                                    </span>
                                    <div className="flex min-w-0 max-w-full flex-nowrap items-center justify-start gap-x-2 overflow-x-auto whitespace-nowrap">
                                      {appointment.kind === "COMPLETED" &&
                                        appointment.consultationId && (() => {
                                          const consultationId =
                                            appointment.consultationId;
                                          return (
                                            <>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  setMedicalRecordId(
                                                    consultationId,
                                                  )
                                                }
                                                className="text-[10px] font-bold text-[#0A5A84] hover:underline"
                                              >
                                                Hồ sơ bệnh án
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  setReviewVisit(null);
                                                  setReviewDetails(null);
                                                  setIsReviewEditing(false);
                                                  setIsReviewLoading(true);
                                                  setReviewError(null);
                                                  setReviewCode(
                                                    appointment.code,
                                                  );
                                                }}
                                                className="text-[10px] font-bold text-[#0A5A84] hover:underline"
                                              >
                                                {appointment.hasReview
                                                  ? "Đã đánh giá"
                                                  : "Đánh giá"}
                                              </button>
                                            </>
                                          );
                                        })()}
                                      {appointment.kind === "COMPLETED" &&
                                        appointment.invoiceId && (
                                          <Link
                                            href={`/hoa-don?invoiceId=${encodeURIComponent(appointment.invoiceId)}`}
                                            className="text-[10px] font-bold text-[#0A5A84] hover:underline"
                                          >
                                            Xem hóa đơn
                                          </Link>
                                        )}
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setDetailCode(appointment.code)
                                        }
                                        className="text-[10px] font-bold text-[#0879AA] hover:underline"
                                      >
                                        Xem chi tiết{" "}
                                        <ChevronRight className="inline h-3.5 w-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                </article>
                              );
                            })}
                          </div>
                        </section>
                      );
                    })}
                  </div>
                )}
              </div>

              <aside className="flex flex-col gap-4 lg:self-start">
                <section className="rounded-2xl border border-[#DCECF8] bg-white p-4">
                  <div className="flex items-start gap-3 border-b border-slate-100 pb-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EAF4FE] text-[#0879AA]">
                      <BarChart className="h-5 w-5" />
                    </span>
                    <div>
                      <h2 className="text-sm font-extrabold text-[#16345E]">
                        Thống kê lịch hẹn
                      </h2>
                      <p className="text-[11px] text-slate-500">
                        Tổng quan lịch hẹn của bạn tại MediConnect
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    {historyStats.map(({ label, count, color, icon: Icon }) => (
                      <div key={label} className={`rounded-xl p-3 ${color}`}>
                        <div className="flex items-center gap-2 text-[#0879AA]">
                          <Icon className="h-4 w-4" />
                          <span className="text-lg font-extrabold text-[#16345E]">
                            {count}
                          </span>
                        </div>
                        <p className="mt-1 text-[10px] font-semibold text-slate-600">
                          {label}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="rounded-2xl border border-[#DCECF8] bg-white p-4">
                  <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                    <Calendar className="h-5 w-5 text-[#0879AA]" />
                    <h2 className="text-sm font-extrabold text-[#16345E]">
                      Lịch hẹn theo tháng
                    </h2>
                  </div>
                  <div className="mt-4 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      aria-label="Tháng trước"
                      onClick={() =>
                        setCalendarMonth(
                          new Date(
                            calendarMonth.getFullYear(),
                            calendarMonth.getMonth() - 1,
                            1,
                          ),
                        )
                      }
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 text-[#0879AA] hover:bg-blue-50"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <span className="flex items-center gap-1 text-xs font-extrabold capitalize text-[#16345E]">
                      {monthLabel(calendarMonth)}{" "}
                      <ChevronDown className="h-3.5 w-3.5" />
                    </span>
                    <button
                      type="button"
                      aria-label="Tháng sau"
                      onClick={() =>
                        setCalendarMonth(
                          new Date(
                            calendarMonth.getFullYear(),
                            calendarMonth.getMonth() + 1,
                            1,
                          ),
                        )
                      }
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 text-[#0879AA] hover:bg-blue-50"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="mt-4 grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-slate-500">
                    {["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map(
                      (dayName) => (
                        <span
                          key={dayName}
                          className={dayName === "CN" ? "text-rose-500" : ""}
                        >
                          {dayName}
                        </span>
                      ),
                    )}
                    {calendarDays.map((day, index) => (
                      <span
                        key={`${day ?? "empty"}-${index}`}
                        className={`flex h-7 items-center justify-center rounded-full text-[11px] ${day && calendarAppointmentDays.has(day) ? "bg-[#D9F1FF] font-extrabold text-[#0879AA]" : "text-slate-700"} ${index % 7 === 6 ? "text-rose-500" : ""}`}
                      >
                        {day}
                      </span>
                    ))}
                  </div>
                </section>
              </aside>
            </div>
          )}
        </div>
      </div>

      {/* Popup */}
      {now && detail && (
        <DetailModal
          appt={detail}
          now={now}
          onClose={() => setDetailCode(null)}
          onOpenMedicalRecord={(consultationId) =>
            setMedicalRecordId(consultationId)
          }
        />
      )}
      {now && qr && (
        <QrModal appt={qr} now={now} onClose={() => setQrCode(null)} />
      )}
      {now && reschedule && (
        <RescheduleModal
          key={reschedule.id}
          appt={reschedule}
          now={now}
          onClose={() => setRescheduleCode(null)}
          onConfirm={confirmReschedule}
        />
      )}
      {now && cancel && (
        <CancelModal
          appt={cancel}
          now={now}
          onClose={() => setCancelCode(null)}
          onConfirm={confirmCancel}
        />
      )}
      {reviewCode && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="review-modal-title"
          className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/50 px-4 py-8"
        >
          <div className="mx-auto max-w-6xl rounded-3xl bg-[#F6FAFE] p-4 shadow-2xl sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#2B6CB0]">
                  Phiên khám đã hoàn tất
                </p>
                <h2
                  id="review-modal-title"
                  className="mt-1 text-2xl font-extrabold text-slate-900"
                >
                  Đánh giá phiên khám
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Kiểm tra thông tin phiên khám trước khi gửi đánh giá của bạn.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewCode(null)}
                aria-label="Đóng cửa sổ đánh giá"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {isReviewLoading ? (
              <div className="mt-6 h-96 animate-pulse rounded-2xl bg-white" />
            ) : reviewError ? (
              <p
                role="alert"
                className="mt-6 rounded-2xl bg-red-50 p-5 text-sm font-semibold text-red-700"
              >
                {reviewError}
              </p>
            ) : reviewVisit ? (
              <div className="mt-6 grid items-start gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
                <VisitSummaryCard visit={reviewVisit} />
                {reviewVisit.alreadyReviewed ? (
                  isReviewEditing ? (
                    <ReviewForm
                      visit={reviewVisit}
                      review={reviewDetails ?? undefined}
                      onCancel={() => setIsReviewEditing(false)}
                      onSubmitted={async () => {
                        if (!reviewVisit.consultationId) return;
                        try {
                          const details = await getReview(
                            reviewVisit.consultationId,
                          );
                          setReviewDetails(details);
                        } catch {
                          // Reload appointments even if detail fetch fails transiently
                        }
                        setIsReviewEditing(false);
                        reloadAppointments();
                        flash("Đã cập nhật đánh giá phiên khám thành công.");
                      }}
                    />
                  ) : reviewDetails ? (
                    <div className="rounded-2xl bg-white p-6 shadow-[0_6px_24px_rgba(10,90,132,0.08)]">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                          <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#2B6CB0]">
                            Đánh giá của bạn
                          </p>
                          <h3 className="mt-1 text-xl font-extrabold text-slate-900">
                            Chi tiết đánh giá phiên khám
                          </h3>
                        </div>
                        {reviewDetails.canEdit && (
                          <button
                            type="button"
                            onClick={() => setIsReviewEditing(true)}
                            className="rounded-full bg-[#0A5A84] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#08486B]"
                          >
                            Sửa đánh giá
                          </button>
                        )}
                      </div>
                      <div className="mt-6 grid gap-3 sm:grid-cols-2">
                        <div className="rounded-xl bg-blue-50/70 p-4">
                          <p className="text-xs font-semibold text-slate-500">
                            Đánh giá bác sĩ
                          </p>
                          <p className="mt-1 flex items-center gap-2 text-2xl font-extrabold text-[#0A5A84]">
                            {reviewDetails.doctorRating}/5
                            <Star className="h-5 w-5 fill-amber-400 text-amber-400" />
                          </p>
                        </div>
                        <div className="rounded-xl bg-blue-50/70 p-4">
                          <p className="text-xs font-semibold text-slate-500">
                            Đánh giá dịch vụ
                          </p>
                          <p className="mt-1 flex items-center gap-2 text-2xl font-extrabold text-[#0A5A84]">
                            {reviewDetails.serviceRating}/5
                            <Star className="h-5 w-5 fill-amber-400 text-amber-400" />
                          </p>
                        </div>
                      </div>
                      <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50 p-4">
                        <p className="text-xs font-semibold text-slate-500">
                          Nhận xét
                        </p>
                        <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                          {reviewDetails.comment || "Bạn chưa để lại nhận xét."}
                        </p>
                      </div>
                      <p className="mt-4 text-xs text-slate-400">
                        Bạn còn {reviewDetails.canEdit ? 1 : 0} lần chỉnh sửa
                        đánh giá.
                      </p>
                    </div>
                  ) : (
                    <div className="h-72 animate-pulse rounded-2xl bg-white" />
                  )
                ) : (
                  <ReviewForm
                    visit={reviewVisit}
                    onCancel={() => setReviewCode(null)}
                    onSubmitted={() => {
                      setReviewCode(null);
                      reloadAppointments();
                      flash("Đã gửi đánh giá phiên khám thành công.");
                    }}
                  />
                )}
              </div>
            ) : (
              <p className="mt-6 rounded-2xl bg-white p-5 text-sm text-slate-600">
                Không tìm thấy phiên khám cần đánh giá.
              </p>
            )}
          </div>
        </div>
      )}
      {medicalRecordId && (
        <ConsultationRecordModal
          record={medicalRecord}
          isLoading={isMedicalRecordLoading}
          error={medicalRecordError}
          onClose={() => setMedicalRecordId(null)}
        />
      )}
    </section>
  );
}
