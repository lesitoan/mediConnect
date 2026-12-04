"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Star } from "@/components/layout/icons";
import {
  getPublicDoctors,
  type PublicDoctor,
} from "@/features/providers/services/providersService";

function formatDoctorTitle(doctor: PublicDoctor) {
  const parts: string[] = [];
  if (doctor.academicTitle === "PROFESSOR") parts.push("GS");
  if (doctor.academicTitle === "ASSOCIATE_PROFESSOR") parts.push("PGS");
  if (doctor.qualification) parts.push(doctor.qualification);
  return parts.length > 0 ? parts.join(" · ") : "Bác sĩ chuyên khoa";
}

function getDoctorInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((part) => part[0] ?? "")
    .join("")
    .toUpperCase();
}

function Stars({ value }: { value: number }) {
  return (
    <div className="flex items-center gap-0.5 text-amber-400">
      {Array.from({ length: 5 }).map((_, i) => (
        <Star
          key={i}
          className={`h-3.5 w-3.5 ${i < Math.round(value) ? "" : "text-slate-200"}`}
        />
      ))}
    </div>
  );
}

export default function DoctorsSection() {
  const [doctors, setDoctors] = useState<PublicDoctor[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isCurrent = true;
    const controller = new AbortController();
    getPublicDoctors(controller.signal)
      .then((items) => {
        if (isCurrent) setDoctors(items);
      })
      .catch(() => undefined)
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });
    return () => {
      isCurrent = false;
      controller.abort();
    };
  }, []);

  const visibleDoctors = doctors.slice(0, 4);

  return (
    <section className="bg-[#F3F7FE] py-16">
      <div className="mx-auto max-w-7xl px-4">
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-block rounded-full bg-teal-100/80 px-4 py-1.5 text-[11px] font-bold uppercase tracking-wide text-teal-800">
            Đội ngũ bác sĩ chuyên gia
          </span>
          <h2 className="mt-4 text-3xl font-extrabold text-slate-900 md:text-4xl">
            Chuyên Gia Y Tế Hàng Đầu
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-slate-600">
            Đội ngũ bác sĩ chuyên khoa đang hoạt động tại hệ thống MediConnect,
            luôn tận tâm vì sức khỏe người bệnh.
          </p>
        </div>

        {isLoading ? (
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <div
                key={index}
                className="h-80 animate-pulse rounded-2xl bg-white/80"
              />
            ))}
          </div>
        ) : visibleDoctors.length === 0 ? (
          <p className="mt-10 text-center text-sm text-slate-500">
            Danh sách bác sĩ đang được cập nhật.
          </p>
        ) : (
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {visibleDoctors.map((doctor) => {
              const title = formatDoctorTitle(doctor);
              const rating =
                typeof doctor.averageRating === "number" &&
                (doctor.reviewCount ?? 0) > 0
                  ? doctor.averageRating
                  : null;
              return (
                <article
                  key={doctor.id}
                  className="group flex flex-col overflow-hidden rounded-2xl bg-white shadow-[0_4px_20px_rgba(23,74,143,0.08)] transition duration-200 hover:-translate-y-1 hover:shadow-[0_10px_30px_rgba(23,74,143,0.16)]"
                >
                  <div className="relative flex aspect-[4/3.6] w-full items-center justify-center overflow-hidden bg-gradient-to-br from-[#DCEEFF] to-[#EAF5FD]">
                    {doctor.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={doctor.avatarUrl}
                        alt={doctor.user.fullName}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <span className="flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-[#2B6CB0] to-[#0A5A84] text-2xl font-extrabold text-white shadow">
                        {getDoctorInitials(doctor.user.fullName)}
                      </span>
                    )}
                    <span className="absolute bottom-3 left-3 rounded-full bg-[#174A8F]/90 px-3 py-1 text-[11px] font-semibold text-white backdrop-blur">
                      {doctor.specialty.name}
                    </span>
                    <span className="absolute bottom-3 right-3 rounded bg-white/95 px-2 py-1 text-[11px] font-bold text-slate-700 shadow-sm">
                      Phòng {doctor.specialty.roomCode}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col px-5 pb-5 pt-4 text-center">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-[#2B6CB0]">
                      {title}
                    </p>
                    <h3 className="mt-1 text-lg font-bold text-slate-900">
                      {doctor.user.fullName}
                    </h3>

                    {rating !== null ? (
                      <div className="mt-2 flex items-center justify-center gap-2">
                        <Stars value={rating} />
                        <span className="text-xs font-semibold text-slate-500">
                          {rating.toFixed(1)} ({doctor.reviewCount})
                        </span>
                      </div>
                    ) : (
                      <p className="mt-2 line-clamp-2 text-xs text-slate-500">
                        {doctor.bio ?? "Tiếp nhận khám ngoại trú theo lịch hẹn."}
                      </p>
                    )}

                    <Link
                      href={`/dat-lich?specialty=${encodeURIComponent(doctor.specialty.id)}&doctor=${encodeURIComponent(doctor.id)}`}
                      className="mt-auto block rounded-lg bg-blue-50 py-2.5 text-sm font-bold text-[#174A8F] transition hover:bg-[#174A8F] hover:text-white"
                    >
                      Đặt lịch khám
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <div className="mt-10 flex justify-center">
          <Link
            href="/chuyen-khoa"
            className="inline-flex items-center gap-2 rounded-xl bg-[#2B6CB0] px-8 py-3.5 text-sm font-bold uppercase text-white shadow transition hover:bg-[#174A8F]"
          >
            Xem chuyên khoa &amp; bác sĩ
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
