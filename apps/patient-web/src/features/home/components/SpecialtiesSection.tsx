"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Stethoscope } from "@/components/layout/icons";
import {
  getPublicSpecialties,
  type PublicSpecialty,
} from "@/features/specialties/services/specialtiesService";

const TONE_CLASSES = [
  "bg-blue-50 text-[#174A8F]",
  "bg-teal-50 text-[#0F5A7A]",
] as const;

export default function SpecialtiesSection() {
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

  const visibleSpecialties = specialties.slice(0, 8);

  return (
    <section className="bg-[#F3F7FE] py-16">
      <div className="mx-auto max-w-7xl px-4">
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-block rounded-full bg-blue-100/70 px-4 py-1.5 text-[11px] font-bold uppercase tracking-wide text-[#2B6CB0]">
            Dịch vụ y tế tiêu chuẩn
          </span>
          <h2 className="mt-4 text-3xl font-extrabold text-slate-900 md:text-4xl">
            Chuyên khoa &amp; Dịch vụ Y tế
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-slate-600">
            Hệ thống chuyên khoa đang hoạt động với đội ngũ bác sĩ chuyên môn
            cao, phục vụ toàn diện sức khỏe của bạn và gia đình.
          </p>
        </div>

        {isLoading ? (
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <div
                key={index}
                className="h-52 animate-pulse rounded-2xl bg-white/80"
              />
            ))}
          </div>
        ) : visibleSpecialties.length === 0 ? (
          <p className="mt-10 text-center text-sm text-slate-500">
            Danh sách chuyên khoa đang được cập nhật.
          </p>
        ) : (
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {visibleSpecialties.map((specialty, index) => (
              <Link
                key={specialty.id}
                href={`/dat-lich?specialty=${encodeURIComponent(specialty.id)}`}
                className="group flex flex-col items-center rounded-2xl bg-white px-6 py-8 text-center shadow-[0_4px_20px_rgba(23,74,143,0.06)] transition duration-200 hover:-translate-y-1 hover:shadow-[0_10px_30px_rgba(23,74,143,0.15)]"
              >
                <span
                  className={`flex h-16 w-16 items-center justify-center rounded-2xl transition group-hover:scale-105 ${TONE_CLASSES[index % TONE_CLASSES.length]}`}
                >
                  <Stethoscope className="h-7 w-7" />
                </span>

                <h3 className="mt-5 text-[15px] font-extrabold uppercase leading-snug text-slate-800 transition group-hover:text-[#174A8F]">
                  {specialty.name}
                </h3>
                <p className="mt-1 text-[11px] font-semibold text-[#2B6CB0]">
                  Phòng {specialty.roomCode}
                </p>
                <p className="mt-3 line-clamp-3 text-xs leading-relaxed text-slate-500">
                  {specialty.description ??
                    "Khám, tư vấn và theo dõi điều trị ngoại trú theo quy trình MediConnect."}
                </p>
              </Link>
            ))}
          </div>
        )}

        <div className="mt-10 flex justify-center">
          <Link
            href="/chuyen-khoa"
            className="inline-flex items-center gap-2 rounded-xl bg-[#2B6CB0] px-8 py-3.5 text-sm font-bold uppercase text-white shadow transition hover:bg-[#174A8F]"
          >
            Xem tất cả chuyên khoa
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
