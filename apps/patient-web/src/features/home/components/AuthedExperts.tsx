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

export default function AuthedExperts() {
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

  const visibleDoctors = doctors.slice(0, 3);

  return (
    <section className="bg-[#EAF3FD] py-12">
      <div className="mx-auto max-w-7xl px-4">
        <p className="text-[10px] font-bold uppercase tracking-wide text-[#0A5A84]">
          Đội ngũ y tế đang tiếp nhận
        </p>
        <h2 className="mt-1.5 text-3xl font-extrabold text-slate-900 md:text-4xl">
          Bác sĩ chuyên khoa tại MediConnect
        </h2>

        {isLoading ? (
          <div className="mt-7 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <div
                key={index}
                className="h-24 animate-pulse rounded-2xl bg-white/80"
              />
            ))}
          </div>
        ) : (
          <div className="mt-7 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {visibleDoctors.map((doctor) => (
              <Link
                key={doctor.id}
                href={`/dat-lich?specialty=${encodeURIComponent(doctor.specialty.id)}&doctor=${encodeURIComponent(doctor.id)}`}
                className="group flex items-center gap-4 rounded-2xl bg-white p-3.5 shadow-[0_4px_20px_rgba(10,90,132,0.06)] transition duration-200 hover:-translate-y-1 hover:shadow-[0_10px_30px_rgba(10,90,132,0.14)]"
              >
                {doctor.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={doctor.avatarUrl}
                    alt={doctor.user.fullName}
                    className="h-16 w-16 shrink-0 rounded-full object-cover ring-2 ring-white"
                  />
                ) : (
                  <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#2B6CB0] to-[#0A5A84] text-lg font-extrabold text-white ring-2 ring-white">
                    {getDoctorInitials(doctor.user.fullName)}
                  </span>
                )}
                <span className="min-w-0 leading-tight">
                  <span className="block truncate text-[11px] font-bold text-[#0A5A84]">
                    {doctor.qualification ?? "Bác sĩ chuyên khoa"} · Phòng{" "}
                    {doctor.specialty.roomCode}
                  </span>
                  <span className="mt-1 block truncate text-lg font-bold text-slate-900 transition group-hover:text-[#0A5A84]">
                    {doctor.user.fullName}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-slate-500">
                    {doctor.specialty.name}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
