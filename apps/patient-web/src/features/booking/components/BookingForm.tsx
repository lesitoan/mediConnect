
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Calendar,
  CalendarCheck,
  Check,
  Clock,
  Info,
  MapPin,
  ShieldCheck,
  Stethoscope,
  Sun,
  Sunset,
} from "@/components/layout/icons";

import BookingConsultCard from "./BookingSidebar";
import { clearSession, useAuth } from "@/features/auth/useAuth";

import {
  ApiRequestError,
  bookAppointment,
  getAppointmentAvailability,
  type AvailabilitySlot,
} from "@/features/appointments/services/appointmentsService";

import {
  getPublicDoctors,
  type PublicDoctor,
} from "@/features/providers/services/providersService";

import {
  getPublicSpecialties,
  type PublicSpecialty,
} from "@/features/specialties/services/specialtiesService";

import {
  buildBookableClinicDays,
  BOOKABLE_DAYS_AHEAD,
  formatClinicDateKey,
  formatClinicDateVN,
  formatClinicTimeValue,
  formatClinicWeekdayFull,
  formatClinicWeekdayShort,
  getClinicDateParts,
  getClinicMinutesOfDay,
  hasRemainingBookableSlotsToday,
  shouldDefaultToAfternoonSession,
} from "@/lib/date/clinicDate";
import {
  getPatientProfile,
  PatientProfileApiError,
  type PatientProfile,
} from "@/features/profiles/services/patientProfileService";

const SESSIONS = {
  morning: {
    label: "Buổi sáng",
    range: "08:00 - 12:00",
    start: 480,
    end: 720,
  },
  afternoon: {
    label: "Buổi chiều",
    range: "13:00 - 18:00",
    start: 780,
    end: 1080,
  },
} as const;

type SessionKey = keyof typeof SESSIONS;

const SLOT_DURATION_MINUTES = 30;
const BOOKING_LOGIN_URL = "/login?next=%2Fdat-lich";

const TRUST_ITEMS = [
  {
    icon: ShieldCheck,
    title: "Bảo mật thông tin",
    desc: "Thông tin bệnh nhân được bảo vệ",
  },
  {
    icon: Clock,
    title: "Đặt lịch chủ động",
    desc: "Lựa chọn khung giờ khám phù hợp",
  },
  {
    icon: BadgeCheck,
    title: "Xác nhận lịch khám",
    desc: "Kiểm tra thông tin trước khi đặt",
  },
];

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#0879AA] focus:ring-2 focus:ring-[#0879AA]/20 disabled:cursor-not-allowed disabled:bg-slate-50";

const pad = (n: number) => String(n).padStart(2, "0");

const dateKey = formatClinicDateKey;
const fmtVN = formatClinicDateVN;
const buildDays = (now: Date) =>
  buildBookableClinicDays(now, BOOKABLE_DAYS_AHEAD);
const formatTime = formatClinicTimeValue;

// ============================================
// SMALL COMPONENTS
// ============================================

function Stepper({
  step,
  doneNote,
}: {
  step: 1 | 2;
  doneNote?: string;
}) {
  const items = [
    {
      label: "Thời gian",
      sub: step > 1 ? doneNote : undefined,
    },
    {
      label: "Xác nhận",
      sub: step === 2 ? "Kiểm tra & đặt lịch" : undefined,
    },
  ];

  return (
    <ol className="mx-auto flex max-w-sm items-start justify-center rounded-2xl bg-[#F4FAFE] px-3 py-4">
      {items.map((item, index) => {
        const number = index + 1;
        const active = step === number;
        const done = step > number;

        return (
          <li key={item.label} className="flex items-start">
            {index > 0 && (
              <span
                className={`mt-4 h-0.5 w-12 sm:w-24 ${
                  step >= number
                    ? "bg-[#0879AA]"
                    : "bg-slate-200"
                }`}
              />
            )}

            <div className="flex w-28 flex-col items-center gap-1">
              <span
                className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-extrabold ring-4 ${
                  active || done
                    ? "bg-[#0879AA] text-white ring-[#E2F2FC]"
                    : "border border-[#E0EAF3] bg-white text-[#91A0B5] ring-[#F1F6FA]"
                }`}
              >
                {done ? <Check className="h-4 w-4" /> : number}
              </span>

              <span
                className={`text-[10px] font-extrabold uppercase ${
                  active || done
                    ? "text-[#07658D]"
                    : "text-[#91A0B5]"
                }`}
              >
                {number}. {item.label}
              </span>

              {item.sub && (
                <span className="text-center text-[10px] text-slate-500">
                  {item.sub}
                </span>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function Field({
  label,
  required,
  hint,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-center justify-between text-xs font-bold text-slate-700">
        <span>
          {label}
          {required && <span className="text-red-500"> *</span>}
        </span>

        {hint && (
          <span className="font-normal italic text-slate-400">
            {hint}
          </span>
        )}
      </span>

      {children}
    </label>
  );
}

function SummaryRow({
  icon,
  label,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="border-b border-slate-100 py-3 last:border-0">
      <div className="flex items-center gap-2">
        <span className="text-[#0879AA]">{icon}</span>

        <span className="text-[11px] font-semibold text-[#617287]">
          {label}
        </span>
      </div>

      <div className="mt-1 pl-5 text-[12px] leading-relaxed">
        {children}
      </div>
    </div>
  );
}

// ============================================
// BOOKING FORM
// ============================================

export default function BookingForm() {
  const router = useRouter();
  const { user, ready: isAuthReady } = useAuth();

  const [now, setNow] = useState<Date | null>(null);

  const [step, setStep] = useState<1 | 2>(1);
  const [done, setDone] = useState(false);

  const [specialtyId, setSpecialtyId] = useState("");
  const [doctorId, setDoctorId] = useState("");

  const [specialties, setSpecialties] = useState<
    PublicSpecialty[]
  >([]);

  const [doctorsCatalog, setDoctorsCatalog] = useState<
    PublicDoctor[]
  >([]);

  const [isLoadingCatalog, setIsLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState("");

  const [dayIndex, setDayIndex] = useState(0);
  const [session, setSession] = useState<SessionKey>("morning");
  const [slotId, setSlotId] = useState<string | null>(null);
  const [loginRedirectUrl, setLoginRedirectUrl] = useState(BOOKING_LOGIN_URL);

  // Khởi tạo thời gian sau hydration để khớp múi giờ phòng khám và giữ lại query đặt lịch khi cần đăng nhập.
  useEffect(() => {
    const current = new Date();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNow(current);
    const currentPath = `${window.location.pathname}${window.location.search}`;
    if (currentPath && currentPath !== "/dat-lich") {
      setLoginRedirectUrl(`/login?next=${encodeURIComponent(currentPath)}`);
    }
    if (
      hasRemainingBookableSlotsToday(current) &&
      shouldDefaultToAfternoonSession(current)
    ) {
      setSession("afternoon");
    }
  }, []);

  const [availability, setAvailability] = useState<
    AvailabilitySlot[]
  >([]);

  const [availabilityLoadedKey, setAvailabilityLoadedKey] =
    useState("");

  const [availabilityError, setAvailabilityError] = useState("");
  const [bookingError, setBookingError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [patientProfile, setPatientProfile] =
    useState<PatientProfile | null>(null);

  const [isLoadingPatientProfile, setIsLoadingPatientProfile] =
    useState(false);

  const [patientProfileError, setPatientProfileError] =
    useState("");

  const [reason, setReason] = useState("");

  // ============================================
  // LOAD SPECIALTIES & DOCTORS
  // ============================================

  useEffect(() => {
    let isCancelled = false;
    const controller = new AbortController();

    Promise.all([
      getPublicSpecialties(controller.signal),
      getPublicDoctors(controller.signal),
    ])
      .then(([specialtyItems, doctorItems]) => {
        if (isCancelled) return;

        setSpecialties(specialtyItems);
        setDoctorsCatalog(doctorItems);

        const query = new URLSearchParams(
          window.location.search,
        );

        const requestedSpecialty = query.get("specialty");
        const requestedDoctor = query.get("doctor");

        const slugify = (value: string) =>
          value
            .replace(/[đĐ]/g, "d")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "");

        const specialty = specialtyItems.find(
          (item) =>
            item.id === requestedSpecialty ||
            slugify(item.name) === requestedSpecialty,
        );

        const doctor = requestedDoctor
          ? doctorItems.find(
              (item) =>
                item.id === requestedDoctor ||
                slugify(item.user.fullName).endsWith(requestedDoctor),
            )
          : undefined;

        const resolvedSpecialtyId =
          specialty?.id ?? doctor?.specialty.id ?? "";
        const resolvedDoctorId =
          doctor &&
          (!resolvedSpecialtyId || doctor.specialty.id === resolvedSpecialtyId)
            ? doctor.id
            : "";

        setSpecialtyId(resolvedSpecialtyId);
        setDoctorId(resolvedDoctorId);
        setCatalogError("");
      })
      .catch((error: unknown) => {
        if (!isCancelled) {
          setCatalogError(
            error instanceof Error
              ? error.message
              : "Không thể tải danh sách chuyên khoa và bác sĩ.",
          );
        }
      })
      .finally(() => {
        if (!isCancelled) setIsLoadingCatalog(false);
      });

    return () => {
      isCancelled = true;
      controller.abort();
    };
  }, []);

  // ============================================
  // DATE & AVAILABILITY
  // ============================================

  const [availabilityReloadKey, setAvailabilityReloadKey] = useState(0);

  const days = useMemo(
    () => (now ? buildDays(now) : []),
    [now],
  );

  const day = days[dayIndex];

  const availabilityRequestKey =
    `${day ? dateKey(day) : ""}:${specialtyId}:${doctorId}:${availabilityReloadKey}`;

  useEffect(() => {
    if (!day || !specialtyId) return;

    let isCancelled = false;
    const controller = new AbortController();

    const requestKey =
      `${dateKey(day)}:${specialtyId}:${doctorId}:${availabilityReloadKey}`;

    getAppointmentAvailability(
      dateKey(day),
      doctorId || undefined,
      specialtyId,
      controller.signal,
    )
      .then((data) => {
        if (isCancelled) return;

        setAvailability(data);
        setAvailabilityError("");
        setAvailabilityLoadedKey(requestKey);
      })
      .catch((error: unknown) => {
        if (isCancelled) return;

        setAvailability([]);
        setAvailabilityError(
          error instanceof Error
            ? error.message
            : "Không thể tải khung giờ khám.",
        );

        setAvailabilityLoadedKey(requestKey);
      });

    return () => {
      isCancelled = true;
      controller.abort();
    };
  }, [day, doctorId, specialtyId, availabilityReloadKey]);

  const isLoadingAvailability =
    !!specialtyId &&
    availabilityLoadedKey !== availabilityRequestKey;

  const doctors = useMemo(
    () =>
      doctorsCatalog.filter(
        (item) => item.specialty.id === specialtyId,
      ),
    [doctorsCatalog, specialtyId],
  );

  const visibleSlots = useMemo(
    () =>
      availability.filter(
        (slot) =>
          slot.doctor.specialty.id === specialtyId &&
          (!doctorId || slot.doctor.id === doctorId),
      ),
    [availability, doctorId, specialtyId],
  );

  const slots = useMemo(() => {
    const { start, end } = SESSIONS[session];

    const slotsByTime = new Map<
      string,
      Map<string, AvailabilitySlot>
    >();

    for (const slot of visibleSlots) {
      const startsAt = new Date(slot.startsAt);
      const endsAt = new Date(slot.endsAt);

      const minutes = getClinicMinutesOfDay(startsAt);

      const duration =
        (endsAt.getTime() - startsAt.getTime()) / 60000;

      if (
        minutes < start ||
        minutes >= end ||
        duration !== SLOT_DURATION_MINUTES
      ) {
        continue;
      }

      const timeKey = `${slot.startsAt}-${slot.endsAt}`;

      const doctorsAtTime =
        slotsByTime.get(timeKey) ??
        new Map<string, AvailabilitySlot>();

      doctorsAtTime.set(slot.doctor.id, slot);
      slotsByTime.set(timeKey, doctorsAtTime);
    }

    const groupedSlots: Array<
      AvailabilitySlot & {
        availableDoctorCount: number;
        candidateSlotIds: string[];
      }
    > = [];

    for (const doctorsAtTime of slotsByTime.values()) {
      const candidates = Array.from(doctorsAtTime.values());
      const [slot] = candidates;

      if (!slot) continue;

      groupedSlots.push({
        ...slot,
        availableDoctorCount: candidates.length,
        candidateSlotIds: candidates.map((candidate) => candidate.id),
      });
    }

    return groupedSlots;
  }, [session, visibleSlots]);

  const displaySlots = isLoadingAvailability ? [] : slots;

  const specialty = specialties.find(
    (item) => item.id === specialtyId,
  );

  const doctor = doctors.find(
    (item) => item.id === doctorId,
  );

  const selectedSlot = availability.find(
    (slot) => slot.id === slotId,
  );

  const canNext = !!specialtyId && slotId !== null;

  const canSubmit =
    !!patientProfile &&
    !!selectedSlot &&
    !isLoadingPatientProfile;

  // ============================================
  // PATIENT PROFILE
  // ============================================

  const loadPatientProfile = async () => {
    setIsLoadingPatientProfile(true);
    setPatientProfileError("");
    setPatientProfile(null);

    try {
      setPatientProfile(await getPatientProfile());
    } catch (error: unknown) {
      if (
        error instanceof PatientProfileApiError &&
        error.status === 401
      ) {
        clearSession();
        router.push(loginRedirectUrl);
        return;
      }

      setPatientProfileError(
        error instanceof Error
          ? error.message
          : "Không thể tải thông tin tài khoản.",
      );
    } finally {
      setIsLoadingPatientProfile(false);
    }
  };

  const goToConfirmation = async () => {
    if (!canNext || isLoadingPatientProfile) return;

    setStep(2);
    await loadPatientProfile();
  };

  // ============================================
  // SUBMIT BOOKING
  // ============================================

  const goBackToTimeSelection = () => {
    setNow(new Date());
    setBookingError("");
    setAvailabilityReloadKey((key) => key + 1);
    setStep(1);
  };

  const handleSubmit = async (
    e: React.SyntheticEvent,
  ) => {
    e.preventDefault();

    if (isSubmitting || !canSubmit || !selectedSlot || !patientProfile) {
      return;
    }

    if (!user) {
      router.push(loginRedirectUrl);
      return;
    }

    setIsSubmitting(true);
    setBookingError("");

    const selectedGroup = slots.find((item) => item.id === selectedSlot.id);
    const candidateIds =
      !doctorId && selectedGroup?.candidateSlotIds.length
        ? selectedGroup.candidateSlotIds
        : [selectedSlot.id];

    try {
      let lastError: unknown = null;
      let bookedSlotId: string | null = null;

      for (const candidateSlotId of candidateIds) {
        try {
          await bookAppointment({
            appointmentSlotId: candidateSlotId,
            reason: reason.trim() || undefined,
          });
          bookedSlotId = candidateSlotId;
          break;
        } catch (error: unknown) {
          if (
            error instanceof ApiRequestError &&
            error.status === 401
          ) {
            clearSession();
            router.push(loginRedirectUrl);
            return;
          }
          lastError = error;
          const isOverlappingConflict =
            error instanceof ApiRequestError &&
            error.status === 409 &&
            error.message.toLowerCase().includes("overlapping");
          if (
            !(error instanceof ApiRequestError && error.status === 409) ||
            isOverlappingConflict
          ) {
            break;
          }
        }
      }

      if (bookedSlotId) {
        if (bookedSlotId !== selectedSlot.id) {
          setSlotId(bookedSlotId);
        }
        setDone(true);
        return;
      }

      const errorMessage =
        lastError instanceof Error
          ? lastError.message
          : "Không thể đặt lịch khám.";
      setBookingError(errorMessage);

      if (lastError instanceof ApiRequestError && lastError.status === 409) {
        setSlotId(null);
        setNow(new Date());
        setAvailabilityReloadKey((key) => key + 1);
        setStep(1);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // ============================================
  // AUTH GUARD
  // ============================================

  if (!isAuthReady) {
    return (
      <div className="h-[560px] animate-pulse rounded-[24px] bg-white/70" />
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl rounded-[24px] border border-white bg-white p-8 text-center shadow-lg">
        <h2 className="text-xl font-extrabold text-[#102C53]">
          Đăng nhập để đặt lịch khám
        </h2>

        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          Bạn cần đăng nhập tài khoản bệnh nhân trước khi
          chọn và xác nhận lịch khám.
        </p>

        <Link
          href={loginRedirectUrl}
          className="mt-6 inline-flex rounded-full bg-[#0879AA] px-7 py-3 text-sm font-bold text-white transition hover:bg-[#075A81]"
        >
          Đăng nhập
        </Link>
      </div>
    );
  }

  if (!now || !day) {
    return (
      <div className="h-[560px] animate-pulse rounded-[24px] bg-white/70" />
    );
  }

  const slotText = selectedSlot
    ? `${formatTime(selectedSlot.startsAt)} - ${formatTime(selectedSlot.endsAt)}`
    : "";

  // ============================================
  // RENDER
  // ============================================

  return (
    <div>
      <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-[minmax(0,1.8fr)_minmax(320px,1fr)] lg:gap-5">
        {/* LEFT COLUMN */}
        <div className="patient-content-card min-w-0 self-stretch rounded-2xl bg-white p-4 sm:p-5 lg:p-6">
          {done ? (
            <div className="py-12 text-center">
              <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                <CalendarCheck className="h-8 w-8" />
              </span>

              <h2 className="mt-5 text-2xl font-extrabold text-[#102C53]">
                Đặt lịch thành công
              </h2>

              <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-slate-600">
                Lịch khám lúc <b>{slotText}</b> ngày{" "}
                <b>{fmtVN(day)}</b> đã được ghi nhận.
                Thông báo xác nhận sẽ gửi đến{" "}
                <b>
                  {patientProfile?.phone ||
                    patientProfile?.email ||
                    "thông tin liên hệ trên tài khoản"}
                </b>
                .
              </p>

              <Link
                href="/lich-su-lich-hen"
                className="mt-7 inline-flex items-center gap-2 rounded-full bg-[#0879AA] px-7 py-3 text-sm font-bold text-white transition hover:bg-[#075A81]"
              >
                Xem lịch hẹn
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit}>
              <Stepper
                step={step}
                doneNote={
                  selectedSlot
                    ? `Đã chọn: ${slotText}`
                    : undefined
                }
              />

              {/* STEP 1 */}
              {step === 1 && (
                <div className="mt-8">
                  <h2 className="text-[21px] font-extrabold text-[#10213E]">
                    Chọn ngày &amp; khung giờ
                  </h2>

                  <p className="mt-1 text-[12px] text-[#64748B]">
                    Chọn chuyên khoa, bác sĩ và khung giờ khám trống tiếp theo
                    phù hợp với bạn (phòng khám làm việc 08:00 - 18:00).
                  </p>

                  {/* SPECIALTY & DOCTOR */}
                  <div className="mt-6 grid gap-4 md:grid-cols-2">
                    <Field label="Chuyên khoa" required>
                      <select
                        className={inputClass}
                        value={specialtyId}
                        disabled={
                          isLoadingCatalog || !!catalogError
                        }
                        onChange={(e) => {
                          setSpecialtyId(e.target.value);
                          setDoctorId("");
                          setSlotId(null);
                        }}
                      >
                        <option value="">
                          {isLoadingCatalog
                            ? "Đang tải chuyên khoa..."
                            : catalogError
                              ? "Không thể tải chuyên khoa"
                              : specialties.length === 0
                                ? "Chưa có chuyên khoa"
                                : "-- Chọn chuyên khoa --"}
                        </option>

                        {specialties.map((item) => (
                          <option
                            key={item.id}
                            value={item.id}
                          >
                            {item.name}
                          </option>
                        ))}
                      </select>
                    </Field>

                    <Field label="Bác sĩ">
                      <select
                        className={inputClass}
                        value={doctorId}
                        disabled={
                          !specialtyId || isLoadingCatalog
                        }
                        onChange={(e) => {
                          setDoctorId(e.target.value);
                          setSlotId(null);
                        }}
                      >
                        <option value="">
                          {specialtyId
                            ? "Bác sĩ bất kỳ"
                            : "Chọn chuyên khoa trước"}
                        </option>

                        {doctors.map((item) => (
                          <option
                            key={item.id}
                            value={item.id}
                          >
                            {item.user.fullName}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>

                  {catalogError && (
                    <p
                      role="alert"
                      className="mt-3 text-xs text-red-600"
                    >
                      Không thể tải danh sách chuyên khoa
                      và bác sĩ: {catalogError}
                    </p>
                  )}

                  {/* DATE SELECTOR */}
                  <div className="mt-7 flex items-center justify-between gap-3">
                    <h3 className="flex items-center gap-2 text-[12px] font-extrabold uppercase text-[#26364D]">
                      <Calendar className="h-4 w-4 text-[#0879AA]" />
                      Chọn ngày khám
                    </h3>

                    <span className="text-[12px] font-bold text-[#0879AA]">
                      Tháng {getClinicDateParts(day).month} /{" "}
                      {getClinicDateParts(day).year}
                    </span>
                  </div>

                  <div className="mt-3 -mx-1 flex gap-2 overflow-x-auto px-1 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {days.map((date, index) => {
                      const active = index === dayIndex;
                      const parts = getClinicDateParts(date);

                      return (
                        <button
                          key={dateKey(date)}
                          type="button"
                          aria-label={`${formatClinicWeekdayFull(date)}, ${fmtVN(date)}`}
                          title={fmtVN(date)}
                          onClick={() => {
                            setDayIndex(index);
                            setSlotId(null);
                            setBookingError("");
                            const isTodaySelected =
                              dateKey(date) === dateKey(now);
                            setSession(
                              isTodaySelected &&
                                shouldDefaultToAfternoonSession(now)
                                ? "afternoon"
                                : "morning",
                            );
                          }}
                          className={`flex w-14 shrink-0 flex-col items-center rounded-xl border py-2.5 transition ${
                            active
                              ? "border-[#2B6CB0] bg-[#2B6CB0] text-white shadow-md"
                              : "border-slate-200 bg-white text-slate-700 hover:border-[#2B6CB0]"
                          }`}
                        >
                          <span
                            className={`text-[10px] font-bold ${
                              active
                                ? "text-white/80"
                                : "text-slate-400"
                            }`}
                          >
                            {formatClinicWeekdayShort(date)}
                          </span>

                          <span className="text-xl font-extrabold leading-tight">
                            {parts.day}
                          </span>

                          <span
                            className={`text-[9px] sm:text-[10px] ${
                              active
                                ? "text-white/80"
                                : "text-slate-400"
                            }`}
                          >
                            {pad(parts.day)}/{pad(parts.month)}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* SESSION SELECTOR */}
                  <h3 className="mt-6 flex items-center gap-2 text-[12px] font-extrabold uppercase text-[#26364D]">
                    <Clock className="h-4 w-4 text-[#0879AA]" />
                    Chọn buổi &amp; giờ cụ thể
                  </h3>

                  <div className="mt-3 grid grid-cols-2 gap-3">
                    {(
                      Object.keys(SESSIONS) as SessionKey[]
                    ).map((key) => {
                      const item = SESSIONS[key];
                      const active = session === key;
                      const Icon =
                        key === "morning" ? Sun : Sunset;

                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => {
                            setSession(key);
                            setSlotId(null);
                          }}
                          className={`flex flex-col items-center gap-1 rounded-2xl border py-5 transition ${
                            active
                              ? "border-transparent bg-gradient-to-br from-[#2B6CB0] to-[#0E9A8C] text-white shadow-lg"
                              : "border-slate-200 bg-white text-slate-700 hover:border-[#2B6CB0]"
                          }`}
                        >
                          <Icon
                            className={`h-6 w-6 ${
                              active
                                ? "text-amber-300"
                                : "text-amber-500"
                            }`}
                          />

                          <span className="text-sm font-extrabold">
                            {item.label}
                          </span>

                          <span
                            className={`text-xs ${
                              active
                                ? "text-white/85"
                                : "text-slate-500"
                            }`}
                          >
                            {item.range}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* AVAILABLE SLOTS */}
                  <p className="mt-6 text-xs font-semibold text-slate-600">
                    Các khung giờ{" "}
                    {SESSIONS[session].label.toLowerCase()}{" "}
                    khả dụng:
                  </p>

                  {!specialtyId && (
                    <p className="mt-3 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-xs text-blue-700">
                      Vui lòng chọn chuyên khoa để xem
                      lịch khám còn trống.
                    </p>
                  )}

                  {isLoadingAvailability && (
                    <p className="mt-3 text-xs text-slate-500">
                      Đang tải khung giờ còn trống...
                    </p>
                  )}

                  {availabilityError && (
                    <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-600">
                      {availabilityError}
                    </p>
                  )}

                  {bookingError && (
                    <p
                      role="alert"
                      className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-600"
                    >
                      {bookingError}
                    </p>
                  )}

                  {!isLoadingAvailability &&
                    !availabilityError &&
                    specialtyId &&
                    displaySlots.length === 0 && (
                      <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-700">
                        Chưa có ca khám còn trống trong buổi này. Vui lòng thử
                        chọn buổi hoặc ngày khác.
                      </p>
                    )}

                  <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {displaySlots.map((slot) => {
                      const active = slotId === slot.id;

                      return (
                        <button
                          key={slot.id}
                          type="button"
                          onClick={() => setSlotId(slot.id)}
                          className={`rounded-xl border px-2 py-2.5 text-center transition ${
                            active
                              ? "border-[#2B6CB0] bg-blue-50 ring-2 ring-[#2B6CB0]/40"
                              : "border-slate-200 bg-white hover:border-[#2B6CB0]"
                          }`}
                        >
                          <span
                            className={`block text-xs font-bold ${
                              active
                                ? "text-[#174A8F]"
                                : "text-slate-800"
                            }`}
                          >
                            {formatTime(slot.startsAt)} -{" "}
                            {formatTime(slot.endsAt)}
                          </span>

                          <span
                            className={`mt-0.5 block text-[10px] font-bold ${
                              active
                                ? "text-[#2B6CB0]"
                                : "text-emerald-600"
                            }`}
                          >
                            {active
                              ? "Đang chọn"
                              : `Còn ${slot.availableDoctorCount} bác sĩ`}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* NEXT */}
                  <div className="mt-8 flex items-center justify-between gap-3 border-t border-slate-100 pt-6">
                    <p className="text-xs text-slate-400">
                      {!specialtyId
                        ? "Vui lòng chọn chuyên khoa để tiếp tục."
                        : ""}
                    </p>

                    <button
                      type="button"
                      disabled={
                        !canNext || isLoadingPatientProfile
                      }
                      onClick={goToConfirmation}
                      className="inline-flex items-center gap-2 rounded-full bg-[#0879AA] px-8 py-3 text-sm font-bold text-white shadow transition hover:bg-[#075A81] disabled:cursor-not-allowed disabled:bg-slate-300"
                    >
                      {isLoadingPatientProfile
                        ? "Đang tải thông tin..."
                        : "Tiếp tục"}

                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 2 */}
              {step === 2 && (
                <div className="mt-8">
                  <h2 className="text-xl font-extrabold text-[#10213E]">
                    Xác nhận thông tin bệnh nhân
                  </h2>

                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    Thông tin được lấy từ hồ sơ tài khoản
                    của bạn. Kiểm tra lại và xác nhận để
                    đặt lịch.
                  </p>

                  {isLoadingPatientProfile && (
                    <p
                      role="status"
                      className="mt-5 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-xs text-[#174A8F]"
                    >
                      Đang tải thông tin từ hồ sơ
                      tài khoản...
                    </p>
                  )}

                  {patientProfileError && (
                    <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3">
                      <p
                        role="alert"
                        className="text-xs text-rose-600"
                      >
                        {patientProfileError}
                      </p>

                      <button
                        type="button"
                        onClick={loadPatientProfile}
                        disabled={isLoadingPatientProfile}
                        className="mt-3 text-xs font-bold text-rose-700 underline disabled:opacity-50"
                      >
                        Tải lại thông tin
                      </button>
                    </div>
                  )}

                  {patientProfile && (
                    <div className="mt-6 grid gap-5 rounded-2xl border border-blue-100 bg-blue-50/50 p-5 md:grid-cols-2">
                      <Field label="Họ và tên">
                        <div
                          className={`${inputClass} bg-slate-50 font-semibold`}
                        >
                          {patientProfile.fullName}
                        </div>
                      </Field>

                      <Field label="Số điện thoại">
                        <div
                          className={`${inputClass} bg-slate-50 font-semibold`}
                        >
                          {patientProfile.phone ||
                            "Chưa cập nhật"}
                        </div>
                      </Field>

                      <Field label="Địa chỉ Email">
                        <div
                          className={`${inputClass} bg-slate-50 font-semibold`}
                        >
                          {patientProfile.email ||
                            "Chưa cập nhật"}
                        </div>
                      </Field>

                      <Field label="Mã bệnh nhân">
                        <div
                          className={`${inputClass} bg-slate-50 font-semibold`}
                        >
                          {patientProfile.patientCode}
                        </div>
                      </Field>
                    </div>
                  )}

                  <div className="mt-5">
                    <Field
                      label="Triệu chứng / Ghi chú cho bác sĩ"
                      hint="Tùy chọn"
                    >
                      <textarea
                        rows={4}
                        className={inputClass}
                        placeholder="Ví dụ: Đau thắt vùng lưng dưới kéo dài 3 ngày, muốn được tư vấn và kiểm tra."
                        value={reason}
                        onChange={(e) =>
                          setReason(e.target.value)
                        }
                      />
                    </Field>
                  </div>

                  {/* NO BHYT INFORMATION */}
                  <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-[#DDECF9] bg-[#EEF7FF] px-4 py-3 text-xs leading-relaxed text-[#536D86]">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#1682B1]" />

                    <p>
                      <b>Lưu ý quan trọng:</b> Vui lòng có mặt đúng giờ hẹn để
                      làm thủ tục tiếp nhận (trễ nhất <b>15 phút</b> kể từ giờ
                      hẹn; quá hạn lịch sẽ tự động bị bỏ qua). Mang theo{" "}
                      <b>CCCD hoặc Hộ chiếu</b> để xác minh thông tin bệnh nhân.
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={!canSubmit || isSubmitting}
                    className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-[#0879AA] px-6 py-3.5 text-sm font-bold text-white shadow transition hover:bg-[#075A81] disabled:cursor-not-allowed disabled:bg-slate-300"
                  >
                    <CalendarCheck className="h-4 w-4" />

                    {isSubmitting
                      ? "Đang đặt lịch..."
                      : "Xác nhận và đặt lịch"}
                  </button>

                  {bookingError && (
                    <p
                      role="alert"
                      className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-600"
                    >
                      {bookingError}
                    </p>
                  )}

                  {patientProfile && (
                    <p className="mt-4 text-center text-xs leading-relaxed text-slate-500">
                      Bạn sẽ nhận được thông báo xác nhận
                      qua số điện thoại hoặc email trong
                      hồ sơ tài khoản.
                    </p>
                  )}

                  <div className="mt-6 border-t border-slate-100 pt-5">
                    <button
                      type="button"
                      onClick={goBackToTimeSelection}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0879AA] transition hover:text-[#075A81]"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Quay lại chọn ngày &amp; giờ
                    </button>
                  </div>
                </div>
              )}
            </form>
          )}
        </div>

        {/* RIGHT COLUMN */}
        <aside className="relative flex min-w-0 self-stretch flex-col gap-4">
          <section className="patient-content-card flex-1 rounded-2xl bg-white p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <h3 className="flex items-center gap-2 text-[14px] font-extrabold text-[#075A81]">
                <CalendarCheck className="h-5 w-5" />
                Tóm tắt lịch hẹn
              </h3>

              <span className="shrink-0 rounded-full bg-[#EAF5FD] px-3 py-1 text-[10px] font-bold text-[#0879AA]">
                Bước {step}/2
              </span>
            </div>

            <SummaryRow
              icon={<Stethoscope className="h-4 w-4" />}
              label="Chuyên khoa & Bác sĩ"
            >
              {specialty ? (
                <>
                  <b className="block text-[#10213E]">
                    {specialty.name}
                  </b>

                  <span className="text-[#64748B]">
                    {doctor
                        ? doctor.user.fullName
                        : selectedSlot
                            ? selectedSlot.doctor.name
                            : "Bác sĩ bất kỳ"}
                  </span>
                </>
              ) : (
                <span className="text-slate-400">
                  Chưa chọn chuyên khoa
                </span>
              )}
            </SummaryRow>

            <SummaryRow
              icon={<Calendar className="h-4 w-4" />}
              label="Ngày khám dự kiến"
            >
              <b className="block text-[#10213E]">
                {formatClinicWeekdayFull(day)},{" "}
                {fmtVN(day)}
              </b>
            </SummaryRow>

            <SummaryRow
              icon={<Clock className="h-4 w-4" />}
              label="Khung giờ khám"
            >
              {selectedSlot ? (
                <>
                  <b className="block text-[#075A81]">
                    {slotText}
                  </b>
                  <span className="text-[#64748B]">
                    {SESSIONS[session].label}
                  </span>
                </>
              ) : (
                <span className="text-slate-400">
                  Chưa chọn khung giờ
                </span>
              )}
            </SummaryRow>

            <SummaryRow
              icon={<MapPin className="h-4 w-4" />}
              label="Cơ sở & chuyên khoa"
            >
              <b className="block text-[#10213E]">
                Phòng khám đa khoa MediConnect
              </b>

              <span className="block text-[11px] text-[#64748B]">
                216 Nguyễn Công Trứ, An Hải Bắc,
                Sơn Trà, Đà Nẵng
              </span>
            </SummaryRow>

            {!done && (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#DDECF9] bg-[#EEF7FF] px-3.5 py-3">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#1682B1]" />

                <p className="text-[11px] leading-relaxed text-[#536D86]">
                  {step === 1
                    ? 'Vui lòng kiểm tra thông tin đã chọn và nhấn "Tiếp tục" để xác nhận lịch hẹn ở bước tiếp theo.'
                    : 'Vui lòng kiểm tra thông tin bệnh nhân trước khi xác nhận đặt lịch khám.'}
                </p>
              </div>
            )}

            {step === 2 && !done && (
              <div className="mt-4 text-right">
                <button
                  type="button"
                  onClick={goBackToTimeSelection}
                  className="text-xs font-bold text-[#0879AA] underline-offset-2 transition hover:underline"
                >
                  Thay đổi giờ khám
                </button>
              </div>
            )}
          </section>

          <BookingConsultCard />
        </aside>
      </div>

      {/* TRUST CARDS - STEP 2 */}
      {step === 2 && !done && (
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {TRUST_ITEMS.map(
            ({ icon: Icon, title, desc }) => (
              <div
                key={title}
                className="flex items-center gap-3 rounded-2xl border border-white bg-white px-5 py-4 shadow-[0_6px_24px_rgba(23,74,143,0.06)]"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF5FD] text-[#0879AA]">
                  <Icon className="h-5 w-5" />
                </span>

                <span className="leading-tight">
                  <span className="block text-xs font-bold text-[#10213E]">
                    {title}
                  </span>

                  <span className="mt-1 block text-[11px] text-slate-500">
                    {desc}
                  </span>
                </span>
              </div>
            ),
          )}
        </div>
      )}
    </div>
  );
}
