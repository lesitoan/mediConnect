"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Stethoscope } from "@/components/layout/icons";
import {
  getPublicSpecialties,
  type PublicSpecialty,
} from "@/features/specialties/services/specialtiesService";

const TONE_CLASSES = [
  "bg-blue-100 text-[#0A5A84]",
  "bg-sky-200 text-[#0A5A84]",
  "bg-teal-100 text-teal-800",
  "bg-indigo-100 text-indigo-700",
] as const;

export default function AuthedSpecialties() {
  const [specialties, setSpecialties] = useState<PublicSpecialty[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isCurrent = true;
    const controller = new AbortController();
    getPublicSpecialties(controller.signal)
      .then((items) => {
        if (isCurrent) setSpecialties(items);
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

  const visibleSpecialties = specialties.slice(0, 4);
  const countLabel =
    specialties.length > 0
      ? `Xem toàn bộ ${specialties.length} chuyên khoa`
      : "Xem toàn bộ chuyên khoa";

  return (
    <section className="bg-[#F6FAFE] py-12">
      <div className="mx-auto max-w-7xl px-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wide text-[#0A5A84]">
              Dịch vụ lâm sàng mũi nhọn
            </p>
            <h2 className="mt-1.5 text-3xl font-extrabold text-slate-900 md:text-4xl">
              Chuyên khoa đang hoạt động
            </h2>
          </div>
          <Link
            href="/chuyen-khoa"
            className="hidden shrink-0 items-center gap-1.5 text-sm font-bold text-[#0A5A84] transition hover:gap-2.5 sm:inline-flex"
          >
            {countLabel}
            <ArrowRight className="h-4 w-4" />
          </Link>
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
        ) : (
          <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {visibleSpecialties.map((specialty, index) => (
              <Link
                key={specialty.id}
                href={`/dat-lich?specialty=${encodeURIComponent(specialty.id)}`}
                className="group rounded-2xl bg-white p-6 shadow-[0_4px_20px_rgba(10,90,132,0.06)] transition duration-200 hover:-translate-y-1 hover:shadow-[0_10px_30px_rgba(10,90,132,0.14)]"
              >
                <span
                  className={`flex h-11 w-11 items-center justify-center rounded-xl ${TONE_CLASSES[index % TONE_CLASSES.length]}`}
                >
                  <Stethoscope className="h-5 w-5" />
                </span>
                <h3 className="mt-5 text-lg font-bold text-slate-900 transition group-hover:text-[#0A5A84]">
                  {specialty.name}
                </h3>
                <p className="mt-1 text-xs font-semibold text-[#0A5A84]">
                  Phòng {specialty.roomCode}
                </p>
                <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-slate-500">
                  {specialty.description ??
                    "Khám và theo dõi chuyên khoa theo lịch hẹn trực tuyến."}
                </p>
              </Link>
            ))}
          </div>
        )}

        <Link
          href="/chuyen-khoa"
          className="mt-6 inline-flex items-center gap-1.5 text-sm font-bold text-[#0A5A84] sm:hidden"
        >
          {countLabel}
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </section>
  );
}
