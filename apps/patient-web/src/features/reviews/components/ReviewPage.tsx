"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronRight, Home, Star } from "@/components/layout/icons";
import { useAuth } from "@/features/auth/useAuth";
import { getVisit } from "../data";
import { getReview, type ReviewDetails } from "../services/reviewsService";
import ReviewForm from "./ReviewForm";
import VisitSummaryCard from "./VisitSummaryCard";

function Notice({
  title,
  desc,
  href,
  cta,
}: {
  title: string;
  desc: string;
  href: string;
  cta: string;
}) {
  return (
    <div className="mx-auto max-w-lg rounded-2xl bg-white p-10 text-center shadow-[0_6px_24px_rgba(10,90,132,0.08)]">
      <h1 className="text-xl font-extrabold text-slate-900">{title}</h1>
      <p className="mt-3 text-sm text-slate-600">{desc}</p>
      <Link
        href={href}
        className="mt-6 inline-flex rounded-full bg-[#0A5A84] px-7 py-3 text-xs font-bold text-white transition hover:bg-[#08486B]"
      >
        {cta}
      </Link>
    </div>
  );
}

export default function ReviewPage({ code }: { code: string }) {
  const { user, ready } = useAuth();
  const [visit, setVisit] = useState<Awaited<ReturnType<typeof getVisit>>>(null);
  const [reviewDetails, setReviewDetails] = useState<ReviewDetails | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!ready || !user) return;
    let isCurrent = true;
    getVisit(code)
      .then(async (foundVisit) => {
        if (!isCurrent) return;
        setVisit(foundVisit);
        if (foundVisit?.alreadyReviewed && foundVisit.consultationId) {
          const details = await getReview(foundVisit.consultationId);
          if (isCurrent) setReviewDetails(details);
        }
      })
      .catch(() => {
        if (isCurrent) setVisit(null);
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [code, ready, user]);

  if (!ready) return <div className="min-h-[70vh]" aria-hidden="true" />;

  let blocked: React.ReactNode = null;
  if (!user) {
    blocked = (
      <Notice
        title="Vui lòng đăng nhập"
        desc="Bạn cần đăng nhập tài khoản bệnh nhân để đánh giá phiên khám."
        href={`/login?next=${encodeURIComponent(`/lich-su-lich-hen/${code}/danh-gia`)}`}
        cta="Đăng nhập"
      />
    );
  } else if (isLoading) {
    blocked = (
      <Notice
        title="Đang tải phiên khám"
        desc="Đang kiểm tra dữ liệu phiên khám của bạn."
        href="/lich-su-lich-hen"
        cta="Quay lại lịch sử khám"
      />
    );
  } else if (!visit) {
    blocked = (
      <Notice
        title="Không tìm thấy phiên khám"
        desc="Phiên khám không tồn tại hoặc không thuộc tài khoản của bạn."
        href="/lich-su-lich-hen"
        cta="Về Lịch sử khám"
      />
    );
  } else if (visit.status !== "completed" || !visit.isPaid) {
    blocked = (
      <Notice
        title="Chưa thể đánh giá"
        desc="Chỉ những phiên khám đã hoàn tất mới được đánh giá."
        href="/lich-su-lich-hen"
        cta="Về Lịch sử khám"
      />
    );
  }

  return (
    <section className="bg-gradient-to-b from-[#EAF3FD] to-[#F6FAFE] pb-14">
      <div className="mx-auto max-w-7xl px-4">
        <nav aria-label="Breadcrumb" className="pt-5 text-xs text-slate-500">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li>
              <Link
                href="/"
                className="flex items-center gap-1 hover:text-[#0A5A84]"
              >
                <Home className="h-3.5 w-3.5" />
                Trang chủ
              </Link>
            </li>
            <ChevronRight className="h-3 w-3" />
            <li>
              <Link href="/lich-su-lich-hen" className="hover:text-[#0A5A84]">
                Lịch sử khám &amp; Lịch hẹn
              </Link>
            </li>
            <ChevronRight className="h-3 w-3" />
            <li className="font-bold text-[#0A5A84]">Đánh giá phiên khám</li>
          </ol>
        </nav>

        {blocked ? (
          <div className="py-16">{blocked}</div>
        ) : (
          visit && (
            <>
              <div className="mt-5">
                <span className="inline-flex items-center gap-2 rounded-full border border-blue-100 bg-white/80 px-3 py-1 text-[10px] font-bold uppercase text-[#0A5A84]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#2B6CB0]" />
                  Hồ sơ phản hồi chất lượng lâm sàng
                </span>
                <h1 className="mt-3 text-3xl font-extrabold text-slate-900 md:text-4xl">
                  Đánh giá phiên khám bệnh
                </h1>
                <p className="mt-2 text-xs text-slate-500">
                  Ý kiến xác thực của bạn giúp MediConnect không ngừng cải thiện
                  chất lượng khám chữa bệnh.
                </p>
              </div>

              <div className="mt-6 grid items-start gap-6 lg:grid-cols-[340px_1fr]">
                <aside className="lg:sticky lg:top-32">
                  <VisitSummaryCard visit={visit} />
                </aside>
                {visit.alreadyReviewed && !isEditing ? (
                  reviewDetails ? (
                    <div className="rounded-2xl bg-white p-6 shadow-[0_6px_24px_rgba(10,90,132,0.08)]">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                          <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#2B6CB0]">
                            Đánh giá của bạn
                          </p>
                          <h2 className="mt-1 text-xl font-extrabold text-slate-900">
                            Chi tiết đánh giá phiên khám
                          </h2>
                        </div>
                        {reviewDetails.canEdit && (
                          <button
                            type="button"
                            onClick={() => setIsEditing(true)}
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
                    <div className="rounded-2xl bg-white p-6 text-center shadow-[0_6px_24px_rgba(10,90,132,0.08)]">
                      <p className="text-sm font-bold text-slate-800">
                        Phiên khám này đã được đánh giá
                      </p>
                      <p className="mt-2 text-xs text-slate-500">
                        Không thể tải chi tiết đánh giá lúc này. Vui lòng thử
                        lại.
                      </p>
                      {visit.consultationId && (
                        <button
                          type="button"
                          onClick={() => {
                            if (!visit.consultationId) return;
                            void getReview(visit.consultationId).then(
                              setReviewDetails,
                            );
                          }}
                          className="mt-4 rounded-full bg-[#0A5A84] px-5 py-2 text-xs font-bold text-white"
                        >
                          Tải lại chi tiết
                        </button>
                      )}
                    </div>
                  )
                ) : (
                  <ReviewForm
                    visit={visit}
                    review={isEditing ? (reviewDetails ?? undefined) : undefined}
                    onCancel={isEditing ? () => setIsEditing(false) : undefined}
                    onSubmitted={async () => {
                      if (!visit.consultationId) return;
                      const details = await getReview(visit.consultationId);
                      setReviewDetails(details);
                      setIsEditing(false);
                    }}
                  />
                )}
              </div>
            </>
          )
        )}
      </div>
    </section>
  );
}
