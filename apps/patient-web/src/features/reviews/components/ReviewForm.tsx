"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowLeft,
  Check,
  ClipboardList,
  Clock,
  Info,
  MapPin,
  Send,
  Star,
  Stethoscope,
} from "@/components/layout/icons";
import {
  CRITERIA,
  MAX_COMMENT,
  MOODS,
  OVERALL_TEXT,
  type Visit,
} from "../data";
import StarRating from "./StarRating";
import {
  createReview,
  updateReview,
  type ReviewDetails,
  type ReviewInput,
} from "../services/reviewsService";

const CRITERIA_ICON = {
  doctor: Stethoscope,
  waiting: Clock,
  facility: MapPin,
  guidance: ClipboardList,
} as const;

const CARD_CLASS = "patient-content-card rounded-2xl bg-white p-6";

function StepHead({
  n,
  title,
  sub,
}: {
  n: number;
  title: string;
  sub?: string;
}) {
  return (
    <div>
      <p className="text-[10px] font-bold uppercase text-slate-400">
        Bước {n} trên 3
      </p>
      <h2 className="mt-1 text-xl font-extrabold text-slate-900">{title}</h2>
      {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

export default function ReviewForm({
  visit,
  onSubmitted,
  onCancel,
  review,
}: {
  visit: Visit;
  onSubmitted?: () => void | Promise<void>;
  onCancel?: () => void;
  review?: ReviewDetails;
}) {
  const [overall, setOverall] = useState(review?.doctorRating ?? 5);
  const [scores, setScores] = useState<Record<string, number>>(
    Object.fromEntries(
      CRITERIA.map((c) => [
        c.key,
        review?.criteriaRatings?.[c.key] ?? review?.serviceRating ?? 5,
      ]),
    ),
  );
  const [comment, setComment] = useState(review?.comment ?? "");
  const [isConfirming, setIsConfirming] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDone, setIsDone] = useState(false);
  const [error, setError] = useState("");

  const serviceRating = Math.round(
    Object.values(scores).reduce((total, value) => total + value, 0) /
      Object.values(scores).length,
  );

  const submit = async () => {
    setIsSubmitting(true);
    setError("");
    try {
      if (!visit.consultationId) {
        throw new Error("Không tìm thấy phiên khám để đánh giá.");
      }
      const input: ReviewInput = {
        doctorRating: overall,
        serviceRating,
        criteriaRatings: {
          doctor: scores.doctor,
          waiting: scores.waiting,
          facility: scores.facility,
          guidance: scores.guidance,
        },
        comment: comment.trim() || undefined,
      };
      if (review) {
        await updateReview(visit.consultationId, input);
      } else {
        await createReview(visit.consultationId, input);
      }
      if (onSubmitted) {
        await onSubmitted();
      } else {
        setIsDone(true);
      }
    } catch (submitError: unknown) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Không thể gửi đánh giá lúc này. Vui lòng thử lại.",
      );
    } finally {
      setIsSubmitting(false);
      setIsConfirming(false);
    }
  };

  if (isDone) {
    return (
      <div className={`${CARD_CLASS} py-16 text-center`}>
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
          <Check className="h-8 w-8" />
        </span>
        <h2 className="mt-5 text-2xl font-extrabold text-slate-900">
          Cảm ơn bạn đã đánh giá
        </h2>
        <p className="mx-auto mt-3 max-w-md text-sm text-slate-600">
          Phản hồi của bạn về phiên khám <b>#{visit.code}</b> đã được ghi nhận.
        </p>
        <Link
          href="/lich-su-lich-hen"
          className="mt-6 inline-flex rounded-full bg-[#0A5A84] px-7 py-3 text-xs font-bold text-white transition hover:bg-[#08486B]"
        >
          Về Lịch sử khám
        </Link>
      </div>
    );
  }

  const text = OVERALL_TEXT[overall];

  return (
    <div className="space-y-5">
      <section className={CARD_CLASS}>
        <StepHead n={1} title="Bạn cảm thấy thế nào về bác sĩ phụ trách?" />
        <div className="mt-5 rounded-2xl border border-slate-100 bg-slate-50/60 p-6 text-center">
          <div className="flex justify-center">
            <StarRating
              value={overall}
              onChange={setOverall}
              size="lg"
              label="Đánh giá tổng quan bác sĩ"
            />
          </div>
          <p className="mt-3 text-lg font-extrabold text-slate-900">
            {overall}/5 — {text.title}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">{text.desc}</p>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
          {MOODS.map((m) => {
            const isActive = overall === m.value;
            return (
              <button
                key={m.value}
                type="button"
                aria-pressed={isActive}
                onClick={() => setOverall(m.value)}
                className={`flex items-center justify-center gap-1.5 rounded-full border px-3 py-2.5 text-xs font-bold transition ${
                  isActive
                    ? "border-transparent bg-[#0A5A84] text-white shadow"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-blue-50"
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>
      </section>

      <section className={CARD_CLASS}>
        <StepHead
          n={2}
          title="Đánh giá chi tiết tiêu chí chất lượng dịch vụ"
          sub="Chọn số điểm từ 1 đến 5 cho từng mục chuyên môn."
        />
        <ul className="mt-5 space-y-3">
          {CRITERIA.map((c) => {
            const Ico = CRITERIA_ICON[c.key];
            return (
              <li
                key={c.key}
                className="flex flex-col gap-3 rounded-xl border border-slate-100 bg-slate-50/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-[#0A5A84]">
                    <Ico className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-slate-800">{c.title}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {c.desc}
                    </p>
                  </div>
                </div>
                <div className="rounded-lg bg-white px-3 py-1.5 ring-1 ring-slate-100">
                  <StarRating
                    value={scores[c.key]}
                    onChange={(v) => setScores((s) => ({ ...s, [c.key]: v }))}
                    label={c.title}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className={CARD_CLASS}>
        <StepHead
          n={3}
          title="Nhận xét về phiên khám"
          sub="Chia sẻ thêm cảm nhận của bạn để phòng khám nâng cao chất lượng phục vụ."
        />

        <div className="mt-5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="comment" className="font-bold text-slate-700">
              Nội dung nhận xét (không bắt buộc)
            </label>
            <span className="text-[11px] text-slate-400">
              Tối đa {MAX_COMMENT} ký tự ({comment.length})
            </span>
          </div>
          <textarea
            id="comment"
            rows={4}
            maxLength={MAX_COMMENT}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Bác sĩ tư vấn kỹ, giải thích rõ ràng phác đồ điều trị và hướng dẫn theo dõi tại nhà..."
            className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#2B6CB0] focus:bg-white focus:ring-2 focus:ring-[#2B6CB0]/20"
          />
        </div>
      </section>

      {error && (
        <p
          role="alert"
          className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600"
        >
          {error}
        </p>
      )}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-blue-50 px-6 py-3.5 text-xs font-bold text-[#0A5A84] transition hover:bg-blue-100"
          >
            <ArrowLeft className="h-4 w-4" />
            Quay lại
          </button>
        ) : (
          <Link
            href="/lich-su-lich-hen"
            className="inline-flex items-center justify-center gap-2 rounded-full bg-blue-50 px-6 py-3.5 text-xs font-bold text-[#0A5A84] transition hover:bg-blue-100"
          >
            <ArrowLeft className="h-4 w-4" />
            Quay lại Lịch sử khám
          </Link>
        )}
        <button
          type="button"
          onClick={() => setIsConfirming(true)}
          className="inline-flex items-center justify-center gap-2 rounded-full bg-[#0A5A84] px-7 py-3.5 text-xs font-bold text-white shadow transition hover:bg-[#08486B]"
        >
          <Send className="h-4 w-4" />
          {review ? "Cập nhật đánh giá" : "Gửi đánh giá"}
        </button>
      </div>

      <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
        <Info className="h-3.5 w-3.5" />
        Đánh giá của bạn giúp cải thiện chất lượng dịch vụ tại MediConnect mỗi
        ngày.
      </p>

      {isConfirming && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Xác nhận gửi đánh giá"
          onClick={() => !isSubmitting && setIsConfirming(false)}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/40 px-4"
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl"
          >
            <h3 className="text-lg font-extrabold text-slate-900">
              {review ? "Xác nhận cập nhật đánh giá" : "Xác nhận gửi đánh giá"}
            </h3>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">Đánh giá bác sĩ</dt>
                <dd className="flex items-center gap-1 font-bold text-slate-900">
                  {overall}/5
                  <Star className="h-4 w-4 text-amber-400" />
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">Điểm dịch vụ trung bình</dt>
                <dd className="flex items-center gap-1 font-bold text-slate-900">
                  {serviceRating}/5
                  <Star className="h-4 w-4 text-amber-400" />
                </dd>
              </div>
            </dl>
            <p className="mt-4 text-xs text-slate-500">
              {review
                ? "Bạn chỉ được chỉnh sửa đánh giá tối đa 1 lần."
                : "Sau khi gửi, bạn có thể chỉnh sửa đánh giá tối đa 1 lần."}
            </p>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setIsConfirming(false)}
                disabled={isSubmitting}
                className="flex-1 rounded-full border border-slate-200 py-2.5 text-xs font-bold text-slate-600 transition hover:bg-slate-50"
              >
                Xem lại
              </button>
              <button
                type="button"
                onClick={() => void submit()}
                disabled={isSubmitting}
                className="flex-1 rounded-full bg-[#0A5A84] py-2.5 text-xs font-bold text-white transition hover:bg-[#08486B] disabled:bg-slate-300"
              >
                {isSubmitting ? "Đang gửi..." : "Xác nhận gửi"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
