"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight } from "@/components/layout/icons";
import {
  getPublicSpecialties,
  type PublicSpecialty,
} from "@/features/specialties/services/specialtiesService";
import SpecialtyIcon from "@/features/specialties/components/SpecialtyIcon";

export default function AuthedSpecialties() {
  const [specialties, setSpecialties] = useState<PublicSpecialty[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    const controller = new AbortController();
    getPublicSpecialties(controller.signal)
      .then((items) => {
        if (isCurrent) setSpecialties(items);
      })
      .catch(() => {
        if (isCurrent) setLoadError(true);
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });
    return () => {
      isCurrent = false;
      controller.abort();
    };
  }, [retryKey]);

  const visibleSpecialties = specialties.slice(0, 4);
  const countLabel =
    specialties.length > 0
      ? `Xem toàn bộ ${specialties.length} chuyên khoa`
      : "Xem toàn bộ chuyên khoa";

  return (
    <section className="bg-[#F2F7FE] pt-14 pb-6 md:pt-16 md:pb-8">
      <div className="patient-page-container">
        <div className="flex flex-col items-center text-center">
          <div className="max-w-2xl">
            <span className="inline-flex rounded-full border border-blue-200 bg-white px-4 py-1.5 text-[11px] font-bold uppercase tracking-wide text-[#174A8F]">
              Chăm sóc theo chuyên khoa
            </span>
            <h2 className="patient-section-title mt-4">
              Chuyên khoa đang tiếp nhận
            </h2>
            <p className="mt-3 text-sm leading-7 text-slate-600">
              Tìm chuyên khoa phù hợp và xem các khung giờ đặt lịch hiện có.
            </p>
          </div>
        </div>

        {isLoading ? (
          <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <div
                key={index}
                className="h-48 animate-pulse rounded-2xl bg-white/80"
              />
            ))}
          </div>
        ) : loadError ? (
          <div
            role="alert"
            className="mt-8 rounded-2xl border border-red-100 bg-white p-6 text-center"
          >
            <p className="text-sm font-semibold text-slate-800">
              Không thể tải danh sách chuyên khoa lúc này.
            </p>
            <button
              type="button"
              onClick={() => {
                setIsLoading(true);
                setLoadError(false);
                setRetryKey((value) => value + 1);
              }}
              className="mt-4 rounded-lg bg-[#174A8F] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#123E78]"
            >
              Thử tải lại
            </button>
          </div>
        ) : visibleSpecialties.length === 0 ? (
          <p role="status" className="mt-8 text-sm text-slate-600">
            Chưa có chuyên khoa đang tiếp nhận để hiển thị.
          </p>
        ) : (
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {visibleSpecialties.map((specialty) => (
              <Link
                key={specialty.id}
                href={`/dat-lich?specialty=${encodeURIComponent(specialty.id)}`}
                aria-label={`Đặt lịch khám ${specialty.name}`}
                className="patient-content-card group flex min-h-56 flex-col rounded-2xl border-t-4 border-t-[#2B6CB0] bg-white p-5 transition duration-200 hover:-translate-y-1 hover:shadow-[0_12px_32px_rgba(10,90,132,0.14)]"
              >
                <span
                  className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-100 text-[#174A8F]"
                >
                  <SpecialtyIcon name={specialty.name} className="h-6 w-6" />
                </span>
                <h3 className="mt-4 text-base font-bold text-slate-900 transition group-hover:text-[#174A8F]">
                  {specialty.name}
                </h3>
                <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-600">
                  {specialty.description ??
                    "Xem thông tin và lịch khám còn trống của chuyên khoa."}
                </p>
                <div className="mt-auto flex items-center justify-between gap-2 pt-4 text-xs">
                  {specialty.roomCode && (
                    <span className="text-slate-500">
                      Phòng {specialty.roomCode}
                    </span>
                  )}
                  <span className="ml-auto inline-flex items-center gap-1 font-bold text-[#174A8F]">
                    Đặt lịch
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}

        <div className="mt-8 flex justify-center">
          <Link
            href="/chuyen-khoa"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#174A8F] bg-white px-5 text-sm font-bold text-[#174A8F] transition hover:bg-blue-50"
          >
            {countLabel}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
