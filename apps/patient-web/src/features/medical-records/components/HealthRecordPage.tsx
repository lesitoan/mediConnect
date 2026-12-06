"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import PatientBreadcrumb from "@/components/layout/PatientBreadcrumb";
import ConsultationRecordModal from "@/features/appointments/components/ConsultationRecordModal";
import { useAuth } from "@/features/auth/useAuth";
import {
  createPatientAllergy,
  getPatientMedicalRecords,
  getPatientProfile,
  type PatientMedicalRecord,
  type PatientProfile,
} from "@/features/profiles/services/patientProfileService";
import { CLINIC_TIME_ZONE } from "@/lib/date/clinicDate";
import {
  fetchConsultationDiagnosticFileBlobUrl,
  getMyConsultation,
  getMyConsultations,
  parseConsultationPrescription,
  type ConsultationMedicalRecord,
  type ConsultationSummary,
} from "../services/medicalRecordsService";

type HealthRecordTab =
  | "VISITS"
  | "PRESCRIPTIONS"
  | "LAB_RESULTS"
  | "ALLERGIES_HISTORY";

const DETAIL_FETCH_BATCH_SIZE = 10;

const INPUT_CLASS =
  "w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-800 outline-none transition focus:border-[#2B6CB0] focus:bg-white focus:ring-2 focus:ring-[#2B6CB0]/20";

function formatDate(value: string | null) {
  if (!value) return "Chưa cập nhật";
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00+07:00`)
    : new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: CLINIC_TIME_ZONE,
  }).format(parsed);
}

function formatDateTime(value: string | null) {
  if (!value) return "Chưa cập nhật";
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: CLINIC_TIME_ZONE,
  }).format(new Date(value));
}

function getSeverityLabel(severity: PatientMedicalRecord["severity"]) {
  if (severity === "SEVERE") return "Nặng";
  if (severity === "MODERATE") return "Trung bình";
  if (severity === "MILD") return "Nhẹ";
  return "Chưa phân loại";
}

function getConfirmationLabel(status: PatientMedicalRecord["status"]) {
  return status === "CONFIRMED" ? "Đã xác nhận" : "Chờ bác sĩ xác nhận";
}

export default function HealthRecordPage() {
  const { user, ready } = useAuth();

  const [profile, setProfile] = useState<PatientProfile | null>(null);
  const [medicalRecords, setMedicalRecords] = useState<PatientMedicalRecord[]>(
    [],
  );
  const [consultations, setConsultations] = useState<ConsultationSummary[]>([]);
  const [consultationDetails, setConsultationDetails] = useState<
    Record<string, ConsultationMedicalRecord>
  >({});
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [activeTab, setActiveTab] = useState<HealthRecordTab>("VISITS");
  const [searchQuery, setSearchQuery] = useState("");
  const [startDateInput, setStartDateInput] = useState("");
  const [endDateInput, setEndDateInput] = useState("");
  const [isDateFilterOpen, setIsDateFilterOpen] = useState(false);
  const [appliedDateRange, setAppliedDateRange] = useState<{
    startDate?: string;
    endDate?: string;
  }>({});
  const [dateFilterError, setDateFilterError] = useState<string | null>(null);

  const [modalConsultationId, setModalConsultationId] = useState<string | null>(
    null,
  );
  const [modalRecord, setModalRecord] =
    useState<ConsultationMedicalRecord | null>(null);
  const [isModalLoading, setIsModalLoading] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const modalRequestIdRef = useRef(0);

  const [isAllergyModalOpen, setIsAllergyModalOpen] = useState(false);
  const [allergyName, setAllergyName] = useState("");
  const [allergySeverity, setAllergySeverity] = useState<
    "MILD" | "MODERATE" | "SEVERE"
  >("MILD");
  const [allergyReaction, setAllergyReaction] = useState("");
  const [allergyDescription, setAllergyDescription] = useState("");
  const [isSavingAllergy, setIsSavingAllergy] = useState(false);
  const [allergyError, setAllergyError] = useState<string | null>(null);

  useEffect(() => {
    if (!ready || !user) return;
    let isCurrent = true;
    const controller = new AbortController();

    Promise.all([
      getPatientProfile(controller.signal),
      getPatientMedicalRecords(controller.signal),
      getMyConsultations(appliedDateRange, controller.signal),
    ])
      .then(([patientProfile, records, visitList]) => {
        if (!isCurrent) return;
        setProfile(patientProfile);
        setMedicalRecords(records);
        setConsultations(visitList);
        setLoadError(null);
        setIsLoading(false);

        if (visitList.length === 0) {
          setConsultationDetails({});
          setIsLoadingDetails(false);
          return;
        }

        setIsLoadingDetails(true);
        void (async () => {
          const detailMap: Record<string, ConsultationMedicalRecord> = {};
          for (
            let index = 0;
            index < visitList.length;
            index += DETAIL_FETCH_BATCH_SIZE
          ) {
            if (!isCurrent || controller.signal.aborted) return;
            const batch = visitList.slice(
              index,
              index + DETAIL_FETCH_BATCH_SIZE,
            );
            const results = await Promise.allSettled(
              batch.map((visit) =>
                getMyConsultation(visit.id, controller.signal),
              ),
            );
            for (const result of results) {
              if (result.status === "fulfilled") {
                detailMap[result.value.id] = result.value;
              }
            }
          }
          if (isCurrent) {
            setConsultationDetails(detailMap);
          }
        })().finally(() => {
          if (isCurrent) setIsLoadingDetails(false);
        });
      })
      .catch((error: unknown) => {
        if (!isCurrent || controller.signal.aborted) return;
        setLoadError(
          error instanceof Error
            ? error.message
            : "Không thể tải hồ sơ sức khỏe lúc này.",
        );
        setIsLoading(false);
      });

    return () => {
      isCurrent = false;
      controller.abort();
    };
  }, [ready, user, reloadKey, appliedDateRange]);

  const handleOpenConsultation = (consultationId: string) => {
    const requestId = ++modalRequestIdRef.current;
    setModalConsultationId(consultationId);
    const cached = consultationDetails[consultationId];
    if (cached) {
      setModalRecord(cached);
      setModalError(null);
      setIsModalLoading(false);
      return;
    }
    setModalRecord(null);
    setModalError(null);
    setIsModalLoading(true);
    void getMyConsultation(consultationId)
      .then((detail) => {
        if (requestId !== modalRequestIdRef.current) return;
        setModalRecord(detail);
        setConsultationDetails((current) => ({
          ...current,
          [detail.id]: detail,
        }));
      })
      .catch((error: unknown) => {
        if (requestId !== modalRequestIdRef.current) return;
        setModalError(
          error instanceof Error
            ? error.message
            : "Không thể tải chi tiết phiên khám.",
        );
      })
      .finally(() => {
        if (requestId === modalRequestIdRef.current) {
          setIsModalLoading(false);
        }
      });
  };

  const handleApplyDateFilter = () => {
    if ((startDateInput && !endDateInput) || (!startDateInput && endDateInput)) {
      setDateFilterError("Vui lòng chọn đầy đủ cả ngày bắt đầu và ngày kết thúc.");
      return;
    }
    if (startDateInput && endDateInput && startDateInput > endDateInput) {
      setDateFilterError("Ngày bắt đầu không được lớn hơn ngày kết thúc.");
      return;
    }
    setDateFilterError(null);
    setIsLoading(true);
    setAppliedDateRange(
      startDateInput && endDateInput
        ? { startDate: startDateInput, endDate: endDateInput }
        : {},
    );
  };

  const handleClearFilters = () => {
    setSearchQuery("");
    setStartDateInput("");
    setEndDateInput("");
    setIsDateFilterOpen(false);
    setDateFilterError(null);
    if (appliedDateRange.startDate || appliedDateRange.endDate) {
      setIsLoading(true);
      setAppliedDateRange({});
    }
  };

  const handleCreateAllergy = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    if (!allergyName.trim() || isSavingAllergy) return;
    setIsSavingAllergy(true);
    setAllergyError(null);
    try {
      await createPatientAllergy({
        name: allergyName.trim(),
        severity: allergySeverity,
        reaction: allergyReaction.trim() || undefined,
        description: allergyDescription.trim() || undefined,
      });
      setAllergyName("");
      setAllergySeverity("MILD");
      setAllergyReaction("");
      setAllergyDescription("");
      setIsAllergyModalOpen(false);
      setIsLoading(true);
      setReloadKey((key) => key + 1);
    } catch (error: unknown) {
      setAllergyError(
        error instanceof Error
          ? error.message
          : "Không thể khai báo dị ứng lúc này.",
      );
    } finally {
      setIsSavingAllergy(false);
    }
  };

  const allergies = useMemo(
    () => medicalRecords.filter((record) => record.recordType === "ALLERGY"),
    [medicalRecords],
  );
  const medicalHistory = useMemo(
    () =>
      medicalRecords.filter(
        (record) => record.recordType === "MEDICAL_HISTORY",
      ),
    [medicalRecords],
  );

  const detailedVisits = useMemo(
    () =>
      consultations
        .map((summary) => ({
          summary,
          detail: consultationDetails[summary.id] ?? null,
        })),
    [consultations, consultationDetails],
  );

  const prescriptionEntries = useMemo(() => {
    return detailedVisits
      .map(({ summary, detail }) => {
        const parsed = parseConsultationPrescription(
          detail?.prescription ?? null,
        );
        const hasContent =
          parsed.items.length > 0 || Boolean(parsed.fallbackText);
        return { summary, detail, parsed, hasContent };
      })
      .filter((entry) => entry.hasContent);
  }, [detailedVisits]);

  const labEntries = useMemo(
    () =>
      detailedVisits.filter(
        ({ detail }) =>
          Boolean(detail?.labOrderNotes?.trim()) ||
          Boolean(detail?.labResultNotes?.trim()),
      ),
    [detailedVisits],
  );

  const filteredVisits = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return detailedVisits;
    return detailedVisits.filter(({ summary, detail }) => {
      const diagnosisNames = detail?.diagnoses
        .map((item) => `${item.diagnosisName} ${item.diagnosisCode ?? ""}`)
        .join(" ");
      const searchable = [
        summary.appointmentCode,
        summary.doctor.fullName,
        summary.specialty.name,
        summary.primaryDiagnosis?.diagnosisName ?? "",
        summary.primaryDiagnosis?.diagnosisCode ?? "",
        diagnosisNames ?? "",
        detail?.clinicalNotes ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return searchable.includes(query);
    });
  }, [detailedVisits, searchQuery]);

  if (!ready) return <div className="min-h-[70vh]" aria-hidden="true" />;

  if (!user) {
    return (
      <section className="patient-page flex items-center justify-center px-4 py-16">
        <div className="patient-page-panel w-full max-w-lg p-8 text-center sm:p-10">
          <h1 className="patient-section-title">
            Vui lòng đăng nhập
          </h1>
          <p className="mt-3 text-sm text-slate-600">
            Bạn cần đăng nhập tài khoản bệnh nhân để xem Sổ khám bệnh điện tử và
            hồ sơ sức khỏe của mình.
          </p>
          <Link
            href="/login?next=%2Fho-so-suc-khoe"
            className="mt-6 inline-flex rounded-full bg-[#0A5A84] px-7 py-3 text-sm font-bold text-white transition hover:bg-[#08486B]"
          >
            Đăng nhập
          </Link>
        </div>
      </section>
    );
  }

  const hasActiveFilter =
    searchQuery.trim().length > 0 ||
    Boolean(appliedDateRange.startDate) ||
    Boolean(appliedDateRange.endDate);
  return (
    <section className="patient-page">
      <PatientBreadcrumb currentPage="health-record" />

      <div className="patient-page-container pb-16 pt-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="patient-page-title">Hồ sơ sức khỏe</h1>
            <p className="patient-page-description mt-2">
              Lịch sử khám, đơn thuốc, kết quả và cảnh báo sức khỏe của bạn.
            </p>
          </div>
        </div>

        {isLoading ? (
          <div className="mt-5 space-y-4">
            <div className="h-12 animate-pulse rounded-xl bg-white/80" />
            <div className="h-64 animate-pulse rounded-2xl bg-white/80" />
          </div>
        ) : loadError || !profile ? (
          <div className="mt-6 rounded-2xl bg-white p-10 text-center shadow-[0_6px_24px_rgba(10,90,132,0.08)]">
            <p role="alert" className="text-sm font-bold text-red-700">
              {loadError || "Không tìm thấy hồ sơ sức khỏe liên kết tài khoản."}
            </p>
            <button
              type="button"
              onClick={() => {
                setIsLoading(true);
                setReloadKey((key) => key + 1);
              }}
              className="mt-5 rounded-full bg-[#0A5A84] px-6 py-2.5 text-xs font-bold text-white transition hover:bg-[#08486B]"
            >
              Thử tải lại
            </button>
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            <div>
              {(appliedDateRange.startDate || appliedDateRange.endDate) && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-[#0A5A84]">
                  <span>
                    Đang lọc toàn bộ lượt khám, đơn thuốc và kết quả CLS từ{" "}
                    <b>{formatDate(appliedDateRange.startDate ?? null)}</b> đến{" "}
                    <b>{formatDate(appliedDateRange.endDate ?? null)}</b>.
                  </span>
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="rounded-full bg-white px-3 py-1 text-[11px] font-bold text-[#0A5A84] ring-1 ring-blue-200 transition hover:bg-blue-100"
                  >
                    Xóa lọc ngày
                  </button>
                </div>
              )}
              <div
                role="group"
                aria-label="Danh mục hồ sơ sức khỏe"
                className="mt-4 flex min-w-0 overflow-x-auto border-b border-[#DCECF8]"
              >
                <button
                  type="button"
                  onClick={() => setActiveTab("VISITS")}
                  aria-pressed={activeTab === "VISITS"}
                  aria-controls="health-record-content"
                  id="health-record-tab-visits"
                  className={`flex min-w-[10rem] flex-1 items-center justify-between gap-3 whitespace-nowrap border-b-2 border-r border-r-white px-4 py-3 text-left text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0A5A84] sm:min-w-0 sm:px-5 ${
                    activeTab === "VISITS"
                      ? "border-b-[#0A5A84] bg-blue-100 text-[#0A5A84]"
                      : "border-b-transparent bg-blue-50 text-[#0A5A84] hover:bg-blue-100"
                  }`}
                >
                  <span>Lịch sử khám</span>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-[#0A5A84] ring-1 ring-blue-200">
                    {consultations.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("PRESCRIPTIONS")}
                  aria-pressed={activeTab === "PRESCRIPTIONS"}
                  aria-controls="health-record-content"
                  id="health-record-tab-prescriptions"
                  className={`flex min-w-[10rem] flex-1 items-center justify-between gap-3 whitespace-nowrap border-b-2 border-r border-r-white px-4 py-3 text-left text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-700 sm:min-w-0 sm:px-5 ${
                    activeTab === "PRESCRIPTIONS"
                      ? "border-b-amber-700 bg-amber-100 text-amber-900"
                      : "border-b-transparent bg-amber-50 text-amber-900 hover:bg-amber-100"
                  }`}
                >
                  <span>Đơn thuốc</span>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-amber-800 ring-1 ring-amber-200">
                    {isLoadingDetails ? "…" : prescriptionEntries.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("LAB_RESULTS")}
                  aria-pressed={activeTab === "LAB_RESULTS"}
                  aria-controls="health-record-content"
                  id="health-record-tab-lab_results"
                  className={`flex min-w-[10rem] flex-1 items-center justify-between gap-3 whitespace-nowrap border-b-2 border-r border-r-white px-4 py-3 text-left text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-700 sm:min-w-0 sm:px-5 ${
                    activeTab === "LAB_RESULTS"
                      ? "border-b-emerald-700 bg-emerald-100 text-emerald-900"
                      : "border-b-transparent bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
                  }`}
                >
                  <span>Cận lâm sàng</span>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-emerald-800 ring-1 ring-emerald-200">
                    {isLoadingDetails ? "…" : labEntries.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("ALLERGIES_HISTORY")}
                  aria-pressed={activeTab === "ALLERGIES_HISTORY"}
                  aria-controls="health-record-content"
                  id="health-record-tab-allergies_history"
                  className={`flex min-w-[10rem] flex-1 items-center justify-between gap-3 whitespace-nowrap border-b-2 border-r border-r-white px-4 py-3 text-left text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-rose-700 sm:min-w-0 sm:px-5 ${
                    activeTab === "ALLERGIES_HISTORY"
                      ? "border-b-rose-700 bg-rose-100 text-rose-900"
                      : "border-b-transparent bg-rose-50 text-rose-900 hover:bg-rose-100"
                  }`}
                >
                  <span>Dị ứng &amp; bệnh sử</span>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-rose-800 ring-1 ring-rose-200">
                    {allergies.length + medicalHistory.length}
                  </span>
                </button>
              </div>
            </div>

            <div
              id="health-record-content"
              role="region"
              aria-labelledby={`health-record-tab-${activeTab.toLowerCase()}`}
              className="rounded-2xl border border-[#DCECF8] bg-white p-4 shadow-[0_6px_24px_rgba(10,90,132,0.06)] sm:p-5"
            >
              {activeTab === "VISITS" && (
                <div>
                  <div className="border-b border-slate-100 pb-3">
                    <h3 className="text-base font-extrabold text-[#102B55]">
                      Lịch sử khám ({filteredVisits.length})
                    </h3>
                  </div>

                  <div className="mt-4 space-y-3">
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        value={searchQuery}
                        onChange={(event) => setSearchQuery(event.target.value)}
                        placeholder="Tìm chẩn đoán, bác sĩ hoặc mã phiếu"
                        aria-label="Tìm kiếm hồ sơ khám"
                        className={`${INPUT_CLASS} min-w-0 flex-1`}
                      />
                      <button
                        type="button"
                        onClick={() => setIsDateFilterOpen((isOpen) => !isOpen)}
                        aria-expanded={isDateFilterOpen}
                        aria-controls="health-record-date-filters"
                        className="shrink-0 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
                      >
                        {isDateFilterOpen ? "Ẩn bộ lọc ngày" : "Lọc theo ngày"}
                      </button>
                      {(hasActiveFilter || startDateInput || endDateInput) && (
                        <button
                          type="button"
                          onClick={handleClearFilters}
                          className="shrink-0 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-600 transition hover:bg-slate-50"
                        >
                          Xóa lọc
                        </button>
                      )}
                    </div>

                    {isDateFilterOpen && (
                      <div
                        id="health-record-date-filters"
                        className="grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-[1fr_1fr_auto]"
                      >
                        <input
                          type="date"
                          value={startDateInput}
                          onChange={(event) => {
                            setStartDateInput(event.target.value);
                            setDateFilterError(null);
                          }}
                          aria-label="Từ ngày"
                          className={INPUT_CLASS}
                        />
                        <input
                          type="date"
                          value={endDateInput}
                          onChange={(event) => {
                            setEndDateInput(event.target.value);
                            setDateFilterError(null);
                          }}
                          aria-label="Đến ngày"
                          className={INPUT_CLASS}
                        />
                        <button
                          type="button"
                          onClick={handleApplyDateFilter}
                          className="rounded-xl bg-[#0A5A84] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#08486B]"
                        >
                          Áp dụng
                        </button>
                      </div>
                    )}
                  </div>

                  {dateFilterError && (
                    <p
                      role="alert"
                      className="mt-2 text-xs font-semibold text-red-600"
                    >
                      {dateFilterError}
                    </p>
                  )}

                  {filteredVisits.length === 0 ? (
                    <div className="mt-6 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center">
                      <p className="text-sm font-bold text-slate-700">
                        {hasActiveFilter
                          ? "Không tìm thấy hồ sơ khám phù hợp với bộ lọc."
                          : "Chưa có hồ sơ khám nào đã hoàn tất."}
                      </p>
                    </div>
                  ) : (
                    <div className="mt-5 divide-y divide-slate-100 rounded-xl border border-slate-200">
                      {filteredVisits.map(({ summary, detail }) => {
                        const parsed = parseConsultationPrescription(
                          detail?.prescription ?? null,
                        );
                        const hasPrescription =
                          parsed.items.length > 0 || Boolean(parsed.fallbackText);
                        const hasLab =
                          Boolean(detail?.labOrderNotes?.trim()) ||
                          Boolean(detail?.labResultNotes?.trim());

                        return (
                          <article
                            key={summary.id}
                            className="flex flex-col gap-3 p-4 transition hover:bg-[#F8FCFF] md:flex-row md:items-center md:justify-between"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="font-extrabold text-[#0A5A84]">
                                  #{summary.appointmentCode}
                                </span>
                                <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-[#0A5A84]">
                                  {summary.specialty.name}
                                </span>
                                <span className="text-slate-500">
                                  {formatDateTime(
                                    summary.completedAt ?? summary.startedAt,
                                  )}
                                </span>
                              </div>
                              <p className="mt-1.5 text-sm font-extrabold text-slate-900">
                                {summary.primaryDiagnosis
                                  ? `${summary.primaryDiagnosis.diagnosisName}${summary.primaryDiagnosis.diagnosisCode ? ` (${summary.primaryDiagnosis.diagnosisCode})` : ""}`
                                  : "Chưa ghi nhận chẩn đoán chính"}
                              </p>
                              <p className="mt-1 text-xs text-slate-600">
                                Bác sĩ phụ trách: <b>{summary.doctor.fullName}</b>
                                {summary.followUpDate
                                  ? ` · Tái khám dự kiến: ${formatDate(summary.followUpDate)}`
                                  : ""}
                              </p>
                              <div className="mt-2 flex flex-wrap gap-2">
                                {hasPrescription && (
                                  <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-amber-700">
                                    Có đơn thuốc ({parsed.items.length || 1})
                                  </span>
                                )}
                                {hasLab && (
                                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                                    Có dữ liệu CLS
                                  </span>
                                )}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleOpenConsultation(summary.id)}
                              className="shrink-0 rounded-full border border-[#0A5A84] bg-white px-4 py-2 text-xs font-bold text-[#0A5A84] transition hover:bg-[#0A5A84] hover:text-white"
                            >
                              Xem hồ sơ chi tiết
                            </button>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {activeTab === "PRESCRIPTIONS" && (
                <div>
                  <div className="border-b border-slate-100 pb-4">
                    <h3 className="text-base font-extrabold text-[#102B55]">
                      Đơn thuốc điện tử ({prescriptionEntries.length})
                    </h3>
                  </div>

                  {isLoadingDetails ? (
                    <p className="py-10 text-center text-xs text-slate-500">
                      Đang tổng hợp đơn thuốc từ các phiên khám...
                    </p>
                  ) : prescriptionEntries.length === 0 ? (
                    <p className="py-10 text-center text-xs text-slate-500">
                      Chưa có đơn thuốc điện tử nào trong sổ khám bệnh của bạn.
                    </p>
                  ) : (
                    <div className="mt-5 space-y-5">
                      {prescriptionEntries.map(({ summary, parsed }) => (
                        <article
                          key={summary.id}
                          className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 sm:p-5"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3">
                            <div>
                              <p className="text-xs font-bold text-[#0A5A84]">
                                #{summary.appointmentCode} ·{" "}
                                {summary.specialty.name} ·{" "}
                                {formatDate(
                                  summary.completedAt ?? summary.startedAt,
                                )}
                              </p>
                              <p className="mt-1 text-sm font-extrabold text-slate-900">
                                {summary.primaryDiagnosis?.diagnosisName ??
                                  "Đơn thuốc theo phiên khám"}
                              </p>
                              <p className="mt-0.5 text-xs text-slate-500">
                                Kê đơn bởi: {summary.doctor.fullName}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleOpenConsultation(summary.id)}
                              className="text-xs font-bold text-[#0A5A84] hover:underline"
                            >
                              Xem hồ sơ ca khám
                            </button>
                          </div>

                          <details className="mt-3 rounded-xl border border-slate-200 bg-white">
                            <summary className="cursor-pointer px-3.5 py-3 text-xs font-bold text-[#0A5A84] marker:text-[#0A5A84]">
                              {parsed.items.length > 0
                                ? `Xem chi tiết ${parsed.items.length} thuốc`
                                : "Xem nội dung đơn thuốc"}
                            </summary>
                            <div className="border-t border-slate-100 p-3.5">
                              {parsed.items.length > 0 ? (
                                <div className="space-y-2.5">
                                  {parsed.items.map((item, index) => (
                                    <div
                                      key={item.id ?? `${summary.id}-${index}`}
                                      className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5"
                                    >
                                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                                        <p className="text-xs font-extrabold text-[#102B55]">
                                          {index + 1}. {item.name}
                                          {item.strength
                                            ? ` (${item.strength})`
                                            : ""}
                                        </p>
                                        <div className="flex flex-wrap gap-2 text-[11px] font-bold text-[#0A5A84]">
                                          {item.quantity !== undefined && (
                                            <span className="rounded-full bg-blue-50 px-2.5 py-0.5">
                                              SL: {item.quantity}
                                            </span>
                                          )}
                                          {item.days !== undefined && (
                                            <span className="rounded-full bg-blue-50 px-2.5 py-0.5">
                                              {item.days} ngày
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                      <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                                        {item.dose && (
                                          <span>Liều: {item.dose}</span>
                                        )}
                                        {item.route && (
                                          <span>Đường dùng: {item.route}</span>
                                        )}
                                        {item.frequency && (
                                          <span>
                                            Tần suất: {item.frequency}
                                          </span>
                                        )}
                                      </div>
                                      {item.instructions && (
                                        <p className="mt-1.5 whitespace-pre-wrap text-xs text-slate-700">
                                          Hướng dẫn: {item.instructions}
                                        </p>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-700">
                                  {parsed.fallbackText}
                                </p>
                              )}
                            </div>
                          </details>
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activeTab === "LAB_RESULTS" && (
                <div>
                  <div className="border-b border-slate-100 pb-4">
                    <h3 className="text-base font-extrabold text-[#102B55]">
                      Chỉ định &amp; Kết quả cận lâm sàng ({labEntries.length})
                    </h3>
                  </div>

                  {isLoadingDetails ? (
                    <p className="py-10 text-center text-xs text-slate-500">
                      Đang tổng hợp kết quả cận lâm sàng...
                    </p>
                  ) : labEntries.length === 0 ? (
                    <p className="py-10 text-center text-xs text-slate-500">
                      Chưa có chỉ định hoặc kết quả cận lâm sàng nào được lưu.
                    </p>
                  ) : (
                    <div className="mt-5 space-y-4">
                      {labEntries.map(({ summary, detail }) => (
                        <article
                          key={summary.id}
                          className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 sm:p-5"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3">
                            <div>
                              <p className="text-xs font-bold text-[#0A5A84]">
                                #{summary.appointmentCode} ·{" "}
                                {summary.specialty.name} ·{" "}
                                {formatDate(
                                  summary.completedAt ?? summary.startedAt,
                                )}
                              </p>
                              <p className="mt-1 text-sm font-extrabold text-slate-900">
                                Bác sĩ: {summary.doctor.fullName}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleOpenConsultation(summary.id)}
                              className="text-xs font-bold text-[#0A5A84] hover:underline"
                            >
                              Xem hồ sơ ca khám
                            </button>
                          </div>

                          <details className="mt-3 rounded-xl border border-slate-200 bg-white">
                            <summary className="cursor-pointer px-3.5 py-3 text-xs font-bold text-[#0A5A84] marker:text-[#0A5A84]">
                              Xem chỉ định, kết quả và tệp đính kèm
                            </summary>
                            <div className="space-y-3 border-t border-slate-100 p-3.5">
                              {detail?.labOrderNotes?.trim() && (
                                <div>
                                  <p className="text-[11px] font-bold uppercase text-slate-500">
                                    Dịch vụ CLS đã chỉ định
                                  </p>
                                  <p className="mt-1 whitespace-pre-wrap text-xs text-slate-700">
                                    {detail.labOrderNotes}
                                  </p>
                                </div>
                              )}

                              {detail?.labResultNotes?.trim() && (
                                <div>
                                  <p className="text-[11px] font-bold uppercase text-slate-500">
                                    Kết quả cận lâm sàng
                                  </p>
                                  <p className="mt-1 whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 text-xs leading-relaxed text-slate-800">
                                    {detail.labResultNotes}
                                  </p>
                                </div>
                              )}

                              {(detail?.diagnosticFiles?.length ?? 0) > 0 && (
                                <div>
                                  <p className="text-[11px] font-bold uppercase text-slate-500">
                                    Hình ảnh kết quả đính kèm
                                  </p>
                                  <div className="mt-2 flex flex-wrap gap-2">
                                    {detail?.diagnosticFiles?.map((file) => (
                                      <button
                                        key={file.id}
                                        type="button"
                                        onClick={() => {
                                          void fetchConsultationDiagnosticFileBlobUrl(
                                            summary.id,
                                            file.id,
                                          ).then((url) => {
                                            window.open(
                                              url,
                                              "_blank",
                                              "noopener,noreferrer",
                                            );
                                            setTimeout(
                                              () => URL.revokeObjectURL(url),
                                              60_000,
                                            );
                                          });
                                        }}
                                        className="rounded-full border border-blue-200 bg-white px-3 py-1.5 text-xs font-bold text-[#0A5A84] transition hover:bg-blue-50"
                                      >
                                        {file.orderRef
                                          ? `${file.orderRef} · `
                                          : ""}
                                        {file.name}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          </details>
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activeTab === "ALLERGIES_HISTORY" && (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                    <div>
                      <h3 className="text-base font-extrabold text-[#102B55]">
                        Dị ứng &amp; Tiền sử bệnh lý
                      </h3>
                      <p className="mt-1 text-xs text-slate-500">
                        Thông tin cần lưu ý khi khám và kê đơn.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsAllergyModalOpen(true)}
                      className="rounded-full bg-[#0A5A84] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#08486B]"
                    >
                      Khai báo dị ứng mới
                    </button>
                  </div>

                  <div className="mt-5 grid gap-5 lg:grid-cols-2">
                    <div className="rounded-xl border border-red-100 bg-red-50/40 p-4">
                      <div className="flex items-center justify-between">
                        <h4 className="text-sm font-extrabold text-red-700">
                          Dị ứng đã ghi nhận ({allergies.length})
                        </h4>
                      </div>
                      {allergies.length === 0 ? (
                        <p className="mt-3 text-xs text-slate-600">
                          Chưa có thông tin dị ứng nào trong hồ sơ.
                        </p>
                      ) : (
                        <ul className="mt-3 space-y-2.5">
                          {allergies.map((record) => (
                            <li
                              key={record.id}
                              className="rounded-xl border border-red-100 bg-white p-3.5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-xs font-extrabold text-slate-900">
                                  {record.name}
                                </p>
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                    record.status === "CONFIRMED"
                                      ? "bg-emerald-50 text-emerald-700"
                                      : "bg-amber-50 text-amber-700"
                                  }`}
                                >
                                  {getConfirmationLabel(record.status)}
                                </span>
                              </div>
                              <p className="mt-1 text-[11px] font-semibold text-red-600">
                                Mức độ: {getSeverityLabel(record.severity)}
                              </p>
                              {record.reaction && (
                                <p className="mt-1 text-xs text-slate-700">
                                  Phản ứng: {record.reaction}
                                </p>
                              )}
                              {record.description && (
                                <p className="mt-1 text-xs text-slate-500">
                                  Ghi chú: {record.description}
                                </p>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="rounded-xl border border-blue-100 bg-blue-50/40 p-4">
                      <h4 className="text-sm font-extrabold text-[#0A5A84]">
                        Tiền sử bệnh lý ({medicalHistory.length})
                      </h4>
                      {medicalHistory.length === 0 ? (
                        <p className="mt-3 text-xs text-slate-600">
                          Chưa có tiền sử bệnh lý nào được ghi nhận.
                        </p>
                      ) : (
                        <ul className="mt-3 space-y-2.5">
                          {medicalHistory.map((record) => (
                            <li
                              key={record.id}
                              className="rounded-xl border border-blue-100 bg-white p-3.5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-xs font-extrabold text-slate-900">
                                  {record.name}
                                </p>
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                    record.status === "CONFIRMED"
                                      ? "bg-emerald-50 text-emerald-700"
                                      : "bg-amber-50 text-amber-700"
                                  }`}
                                >
                                  {getConfirmationLabel(record.status)}
                                </span>
                              </div>
                              {record.description && (
                                <p className="mt-1 text-xs text-slate-600">
                                  {record.description}
                                </p>
                              )}
                              <p className="mt-1.5 text-[10px] text-slate-400">
                                Cập nhật: {formatDate(record.updatedAt)}
                              </p>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {modalConsultationId && (
        <ConsultationRecordModal
          record={modalRecord}
          isLoading={isModalLoading}
          error={modalError}
          onClose={() => setModalConsultationId(null)}
        />
      )}

      {isAllergyModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="health-record-allergy-title"
          onClick={() => !isSavingAllergy && setIsAllergyModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4 py-6"
        >
          <form
            onSubmit={(event) => void handleCreateAllergy(event)}
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"
          >
            <h3
              id="health-record-allergy-title"
              className="text-lg font-extrabold text-slate-900"
            >
              Khai báo dị ứng mới
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Thông tin khai báo sẽ được lưu vào sổ khám bệnh để bác sĩ đối
              chiếu và xác nhận.
            </p>
            <div className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="hr-allergy-name"
                  className="mb-1.5 block text-xs font-bold text-slate-700"
                >
                  Tên tác nhân dị ứng
                </label>
                <input
                  id="hr-allergy-name"
                  className={INPUT_CLASS}
                  value={allergyName}
                  onChange={(event) => setAllergyName(event.target.value)}
                  placeholder="Ví dụ: Penicillin, hải sản, phấn hoa"
                  required
                  maxLength={255}
                />
              </div>
              <div>
                <label
                  htmlFor="hr-allergy-severity"
                  className="mb-1.5 block text-xs font-bold text-slate-700"
                >
                  Mức độ
                </label>
                <select
                  id="hr-allergy-severity"
                  className={INPUT_CLASS}
                  value={allergySeverity}
                  onChange={(event) =>
                    setAllergySeverity(
                      event.target.value as "MILD" | "MODERATE" | "SEVERE",
                    )
                  }
                >
                  <option value="MILD">Nhẹ</option>
                  <option value="MODERATE">Trung bình</option>
                  <option value="SEVERE">Nặng</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="hr-allergy-reaction"
                  className="mb-1.5 block text-xs font-bold text-slate-700"
                >
                  Phản ứng gặp phải
                </label>
                <input
                  id="hr-allergy-reaction"
                  className={INPUT_CLASS}
                  value={allergyReaction}
                  onChange={(event) => setAllergyReaction(event.target.value)}
                  placeholder="Ví dụ: Nổi mề đay, sưng môi, khó thở"
                />
              </div>
              <div>
                <label
                  htmlFor="hr-allergy-desc"
                  className="mb-1.5 block text-xs font-bold text-slate-700"
                >
                  Ghi chú thêm
                </label>
                <textarea
                  id="hr-allergy-desc"
                  className={`${INPUT_CLASS} min-h-20 resize-y`}
                  value={allergyDescription}
                  onChange={(event) =>
                    setAllergyDescription(event.target.value)
                  }
                  placeholder="Thông tin bổ sung nếu có"
                />
              </div>
            </div>

            {allergyError && (
              <p
                role="alert"
                className="mt-4 text-xs font-bold text-red-600"
              >
                {allergyError}
              </p>
            )}

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                disabled={isSavingAllergy}
                onClick={() => setIsAllergyModalOpen(false)}
                className="rounded-xl bg-slate-100 px-5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-200"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={!allergyName.trim() || isSavingAllergy}
                className="rounded-xl bg-[#0A5A84] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#08486B] disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                {isSavingAllergy ? "Đang lưu..." : "Lưu khai báo"}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}

