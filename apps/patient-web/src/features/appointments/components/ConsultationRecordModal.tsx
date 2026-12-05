"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FileText, X } from "@/components/layout/icons";
import {
  fetchConsultationDiagnosticFileBlobUrl,
  parseConsultationPrescription,
  type ConsultationMedicalRecord,
} from "@/features/medical-records/services/medicalRecordsService";

type Props = {
  record: ConsultationMedicalRecord | null;
  isLoading: boolean;
  error: string | null;
  onClose: () => void;
};

function formatDate(value: string | null) {
  if (!value) return "Chưa cập nhật";
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00+07:00`)
    : new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "medium",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(parsed);
}

export default function ConsultationRecordModal({
  record,
  isLoading,
  error,
  onClose,
}: Props) {
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseRef.current();
    };
    document.addEventListener("keydown", handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  const [openingFileId, setOpeningFileId] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  const parsedPrescription = useMemo(
    () => parseConsultationPrescription(record?.prescription ?? null),
    [record?.prescription],
  );

  const hasPrescription =
    parsedPrescription.items.length > 0 ||
    Boolean(parsedPrescription.fallbackText);
  const hasLabDetails = Boolean(
    record?.labOrderNotes?.trim() ||
      record?.labResultNotes?.trim() ||
      (record?.diagnosticFiles?.length ?? 0) > 0,
  );

  const handleOpenDiagnosticFile = async (fileId: string) => {
    if (!record || openingFileId) return;
    setOpeningFileId(fileId);
    setFileError(null);
    try {
      const url = await fetchConsultationDiagnosticFileBlobUrl(
        record.id,
        fileId,
      );
      window.open(url, "_blank", "noopener,noreferrer");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (openError: unknown) {
      setFileError(
        openError instanceof Error
          ? openError.message
          : "Không thể mở ảnh kết quả cận lâm sàng.",
      );
    } finally {
      setOpeningFileId(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="consultation-record-title"
      onClick={onClose}
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/50 px-4 py-8"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="mx-auto max-w-4xl rounded-3xl bg-[#F6FAFE] p-4 shadow-2xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-[#2B6CB0]">
              <FileText className="h-4 w-4" />
              Hồ sơ bệnh án điện tử
            </p>
            <h2
              id="consultation-record-title"
              className="mt-1 text-2xl font-extrabold text-slate-900"
            >
              Chi tiết phiên khám
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Thông tin được khóa sau khi bác sĩ hoàn tất hồ sơ khám.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hồ sơ bệnh án"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {isLoading ? (
          <div className="mt-6 space-y-4">
            <div className="h-24 animate-pulse rounded-2xl bg-white" />
            <div className="h-48 animate-pulse rounded-2xl bg-white" />
          </div>
        ) : error ? (
          <p
            role="alert"
            className="mt-6 rounded-2xl bg-red-50 p-5 text-sm font-semibold text-red-700"
          >
            {error}
          </p>
        ) : record ? (
          <div className="mt-6 space-y-4">
            <section className="rounded-2xl border border-blue-100 bg-white p-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold text-slate-500">
                    Mã phiên khám
                  </p>
                  <p className="mt-1 font-bold text-[#0A5A84]">
                    #{record.appointment.appointmentCode}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-500">
                    Ngày hoàn tất
                  </p>
                  <p className="mt-1 font-bold text-slate-800">
                    {formatDate(record.completedAt)}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-500">Bác sĩ</p>
                  <p className="mt-1 font-bold text-slate-800">
                    {record.doctor.fullName}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-500">
                    Chuyên khoa / phòng
                  </p>
                  <p className="mt-1 font-bold text-slate-800">
                    {record.specialty.name} · {record.room}
                  </p>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-blue-100 bg-white p-5">
              <h3 className="text-base font-extrabold text-slate-900">
                Chẩn đoán
              </h3>
              {record.diagnoses.length ? (
                <div className="mt-3 space-y-3">
                  {record.diagnoses.map((diagnosis) => (
                    <div
                      key={diagnosis.id}
                      className="rounded-xl bg-blue-50/70 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-bold text-[#0A5A84]">
                          {diagnosis.diagnosisName}
                          {diagnosis.isPrimary && (
                            <span className="ml-2 rounded-full bg-emerald-100 px-2 py-1 text-[10px] text-emerald-700">
                              Chẩn đoán chính
                            </span>
                          )}
                        </p>
                        {diagnosis.diagnosisCode && (
                          <span className="text-xs font-semibold text-slate-500">
                            {diagnosis.diagnosisCode}
                          </span>
                        )}
                      </div>
                      {diagnosis.notes && (
                        <p className="mt-2 text-sm text-slate-600">
                          {diagnosis.notes}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-sm text-slate-500">
                  Chưa có thông tin chẩn đoán.
                </p>
              )}
            </section>

            {(record.clinicalNotes ||
              record.patientAdvice ||
              record.followUpDate ||
              record.followUpReason) && (
              <section className="rounded-2xl border border-blue-100 bg-white p-5">
                <h3 className="text-base font-extrabold text-slate-900">
                  Kết luận lâm sàng và hướng xử trí
                </h3>
                {record.clinicalNotes && (
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                    {record.clinicalNotes}
                  </p>
                )}
                {record.patientAdvice && (
                  <div className="mt-3 rounded-xl border border-blue-100 bg-blue-50/70 p-3.5 text-sm text-slate-700">
                    <p className="text-xs font-bold uppercase text-[#0A5A84]">
                      Lời dặn của bác sĩ
                    </p>
                    <p className="mt-1 whitespace-pre-wrap leading-relaxed">
                      {record.patientAdvice}
                    </p>
                  </div>
                )}
                {(record.followUpDate || record.followUpReason) && (
                  <div className="mt-3 text-sm text-[#0A5A84]">
                    {record.followUpDate && (
                      <p className="font-semibold">
                        Ngày hẹn tái khám dự kiến:{" "}
                        {formatDate(record.followUpDate)}
                      </p>
                    )}
                    {record.followUpReason && (
                      <p className="mt-1 text-xs text-slate-600">
                        Lý do tái khám: {record.followUpReason}
                      </p>
                    )}
                  </div>
                )}
              </section>
            )}

            {hasPrescription && (
              <section className="rounded-2xl border border-blue-100 bg-white p-5">
                <h3 className="text-base font-extrabold text-slate-900">
                  Đơn thuốc điện tử
                </h3>
                {parsedPrescription.items.length > 0 ? (
                  <div className="mt-3 space-y-3">
                    {parsedPrescription.items.map((item, index) => (
                      <div
                        key={item.id ?? `${item.name}-${index}`}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <p className="text-sm font-bold text-[#102B55]">
                            {index + 1}. {item.name}
                            {item.strength ? ` (${item.strength})` : ""}
                          </p>
                          <div className="flex flex-wrap gap-2 text-xs font-semibold text-[#0A5A84]">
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
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                          {item.dose && <span>Liều dùng: {item.dose}</span>}
                          {item.route && <span>Đường dùng: {item.route}</span>}
                          {item.frequency && (
                            <span>Tần suất: {item.frequency}</span>
                          )}
                        </div>
                        {item.instructions && (
                          <p className="mt-2 whitespace-pre-wrap text-xs text-slate-700">
                            Hướng dẫn: {item.instructions}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                    {parsedPrescription.fallbackText}
                  </p>
                )}
              </section>
            )}

            {hasLabDetails && (
              <section className="rounded-2xl border border-blue-100 bg-white p-5">
                <h3 className="text-base font-extrabold text-slate-900">
                  Chỉ định và kết quả cận lâm sàng (CLS)
                </h3>
                {record.labOrderNotes?.trim() && (
                  <div className="mt-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Dịch vụ đã chỉ định
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">
                      {record.labOrderNotes}
                    </p>
                  </div>
                )}
                {record.labResultNotes?.trim() && (
                  <div className="mt-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Kết quả cận lâm sàng
                    </p>
                    <p className="mt-1 whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-sm leading-relaxed text-slate-700">
                      {record.labResultNotes}
                    </p>
                  </div>
                )}
                {(record.diagnosticFiles?.length ?? 0) > 0 && (
                  <div className="mt-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Hình ảnh kết quả đính kèm
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {record.diagnosticFiles?.map((file) => (
                        <button
                          key={file.id}
                          type="button"
                          disabled={openingFileId === file.id}
                          onClick={() => void handleOpenDiagnosticFile(file.id)}
                          className="rounded-full border border-blue-200 bg-blue-50 px-3.5 py-1.5 text-xs font-bold text-[#0A5A84] transition hover:bg-blue-100 disabled:opacity-60"
                        >
                          {openingFileId === file.id
                            ? "Đang mở..."
                            : `${file.orderRef ? `${file.orderRef} · ` : ""}${file.name}`}
                        </button>
                      ))}
                    </div>
                    {fileError && (
                      <p className="mt-2 text-xs text-rose-600">{fileError}</p>
                    )}
                  </div>
                )}
              </section>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
