"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  getPublicDoctors,
  type PublicDoctor,
} from "@/features/providers/services/providersService";

function getDoctorInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((part) => part[0] ?? "")
    .join("")
    .toUpperCase();
}

function formatDoctorTitle(doctor: PublicDoctor) {
  const parts: string[] = [];
  if (doctor.academicTitle === "PROFESSOR") parts.push("GS");
  if (doctor.academicTitle === "ASSOCIATE_PROFESSOR") parts.push("PGS");
  if (doctor.qualification) parts.push(doctor.qualification);
  return parts.length > 0 ? parts.join(" · ") : "Bác sĩ chuyên khoa";
}

export default function AuthedExperts() {
  const [doctors, setDoctors] = useState<PublicDoctor[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    const controller = new AbortController();
    getPublicDoctors(controller.signal)
      .then((items) => {
        if (isCurrent) setDoctors(items);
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

  const visibleDoctors = doctors.slice(0, 3);

  return (
    <section className="bg-gradient-to-br from-[#E8F2FE] via-[#F3F8FE] to-[#EAF3FD] pt-0 pb-12 md:pb-14">
      <div className="patient-page-container">
        <div
          aria-hidden="true"
          className="mx-auto h-0.5 w-16 rounded-full bg-[#7FAEDC]"
        />
        <div className="mx-auto mt-8 max-w-2xl text-center">
          <span className="inline-flex rounded-full border border-blue-200 bg-white px-4 py-1.5 text-[11px] font-bold uppercase tracking-wide text-[#174A8F]">
            Đội ngũ bác sĩ đang tiếp nhận
          </span>
          <h2 className="patient-section-title mt-4">
            Bác sĩ tại MediConnect
          </h2>
          <p className="mt-3 text-sm leading-7 text-slate-600">
            Xem chuyên khoa phụ trách và đặt lịch với bác sĩ phù hợp.
          </p>
        </div>

        {isLoading ? (
          <div className="mt-10 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <div
                key={index}
                className="h-64 animate-pulse rounded-2xl bg-white/80"
              />
            ))}
          </div>
        ) : loadError ? (
          <div
            role="alert"
            className="mt-8 rounded-2xl border border-red-100 bg-white p-6 text-center"
          >
            <p className="text-sm font-semibold text-slate-800">
              Không thể tải danh sách bác sĩ lúc này.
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
        ) : visibleDoctors.length === 0 ? (
          <p role="status" className="mt-8 text-sm text-slate-600">
            Chưa có bác sĩ đang tiếp nhận để hiển thị.
          </p>
        ) : (
          <div className="mt-10 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {visibleDoctors.map((doctor) => (
              <article
                key={doctor.id}
                className="patient-content-card group flex min-h-64 flex-col overflow-hidden rounded-2xl bg-white transition duration-200 hover:-translate-y-1 hover:shadow-[0_12px_32px_rgba(10,90,132,0.14)]"
              >
                <div className="flex items-center justify-between gap-3 bg-[#F0F7FF] px-5 py-4">
                  <div className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-[#DCEEFF] to-[#EAF5FD] ring-2 ring-white">
                    {doctor.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={doctor.avatarUrl}
                        alt={doctor.user.fullName}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#2B6CB0] to-[#174A8F] text-lg font-extrabold text-white">
                        {getDoctorInitials(doctor.user.fullName)}
                      </span>
                    )}
                  </div>
                  <span className="rounded-full bg-white px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide text-[#174A8F]">
                    Đang tiếp nhận
                  </span>
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <p className="truncate text-xs font-semibold text-[#174A8F]">
                    {formatDoctorTitle(doctor)}
                  </p>
                  <h3 className="mt-1 truncate text-base font-bold text-slate-900">
                    {doctor.user.fullName}
                  </h3>
                  <p className="mt-1 truncate text-sm text-slate-600">
                    {doctor.specialty.name}
                  </p>
                  <Link
                    href={`/dat-lich?specialty=${encodeURIComponent(doctor.specialty.id)}&doctor=${encodeURIComponent(doctor.id)}`}
                    className="mt-auto inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-[#174A8F] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#123E78]"
                  >
                    Đặt lịch khám
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
