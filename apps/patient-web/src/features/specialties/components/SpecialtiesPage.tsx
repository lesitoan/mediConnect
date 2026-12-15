"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Search } from "@/components/layout/icons";
import PatientBreadcrumb from "@/components/layout/PatientBreadcrumb";
import { getPublicDoctors, type PublicDoctor } from "@/features/providers/services/providersService";
import { norm } from "../data";
import { getPublicSpecialties, type PublicSpecialty } from "../services/specialtiesService";
import SpecialtyCard from "./SpecialtyCard";
import { AiSymptomBanner, ConciergeBar, Hero, Journey } from "./SpecialtySections";
import type { DirectoryMode } from "./SpecialtySections";

const ALL_SPECIALTIES = "ALL_SPECIALTIES";

function getDoctorInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((part) => part[0] ?? "")
    .join("")
    .toUpperCase();
}

function getDoctorTitle(doctor: PublicDoctor) {
  const parts: string[] = [];
  if (doctor.academicTitle === "PROFESSOR") parts.push("GS");
  if (doctor.academicTitle === "ASSOCIATE_PROFESSOR") parts.push("PGS");
  if (doctor.qualification) parts.push(doctor.qualification);
  return parts.length > 0 ? parts.join(" · ") : "Bác sĩ chuyên khoa";
}

export default function SpecialtiesPage() {
  const [query, setQuery] = useState("");
  const [selectedSpecialtyId, setSelectedSpecialtyId] =
    useState(ALL_SPECIALTIES);
  const [directoryMode, setDirectoryMode] =
    useState<DirectoryMode>("SPECIALTIES");
  const [specialties, setSpecialties] = useState<PublicSpecialty[]>([]);
  const [doctors, setDoctors] = useState<PublicDoctor[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  const doctorsBySpecialty = useMemo(() => {
    const result = new Map<string, PublicDoctor[]>();
    for (const doctor of doctors) {
      const current = result.get(doctor.specialty.id) ?? [];
      current.push(doctor);
      result.set(doctor.specialty.id, current);
    }
    return result;
  }, [doctors]);

  useEffect(() => {
    let isCancelled = false;
    const controller = new AbortController();
    Promise.all([
      getPublicSpecialties(controller.signal),
      getPublicDoctors(controller.signal),
    ])
      .then(([specialtyItems, doctorItems]) => {
        if (isCancelled) return;
        setSpecialties(specialtyItems);
        setDoctors(doctorItems);
      })
      .catch(() => {
        if (!isCancelled) setLoadError(true);
      })
      .finally(() => {
        if (!isCancelled) setIsLoading(false);
      });
    return () => {
      isCancelled = true;
      controller.abort();
    };
  }, [retryKey]);

  const list = useMemo(() => {
    const q = norm(query.trim());
    return specialties.filter((specialty) => {
      if (!q) return true;
      const specialtyDoctors = doctorsBySpecialty.get(specialty.id) ?? [];
      return (
        norm(specialty.name).includes(q) ||
        norm(specialty.code).includes(q) ||
        norm(specialty.description ?? "").includes(q) ||
        specialtyDoctors.some((doctor) => norm(doctor.user.fullName).includes(q))
      );
    });
  }, [doctorsBySpecialty, query, specialties]);

  const filteredDoctors = useMemo(() => {
    const q = norm(query.trim());
    return doctors.filter((doctor) => {
      if (
        selectedSpecialtyId !== ALL_SPECIALTIES &&
        doctor.specialty.id !== selectedSpecialtyId
      ) {
        return false;
      }
      if (!q) return true;
      return [
        doctor.user.fullName,
        doctor.doctorCode,
        doctor.qualification ?? "",
        doctor.specialty.name,
        doctor.specialty.code,
      ].some((value) => norm(value).includes(q));
    });
  }, [doctors, query, selectedSpecialtyId]);

  const scrollTo = (id: string) =>
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <section className="patient-page">
      <PatientBreadcrumb currentPage="specialties" />
      <div className="patient-page-container pb-14">

        <Hero
          onList={(mode) => {
            setDirectoryMode(mode);
            scrollTo("list");
          }}
          onAi={() => scrollTo("ai")}
          directoryMode={directoryMode}
          specialtyCount={isLoading || loadError ? null : specialties.length}
          doctorCount={isLoading || loadError ? null : doctors.length}
        />

        <div
          id="list"
          className="patient-content-card scroll-mt-32 rounded-2xl bg-white p-4 sm:p-5"
        >
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
              <div className="flex min-w-0 flex-1 flex-col gap-3 md:flex-row">
                <div className="flex min-h-12 min-w-0 flex-1 items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 transition focus-within:border-[#2B6CB0] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#2B6CB0]/20">
                  <Search className="h-4 w-4 text-slate-400" />
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder={
                      directoryMode === "DOCTORS"
                        ? "Tìm theo tên bác sĩ, mã bác sĩ hoặc chuyên khoa"
                        : "Tìm theo tên chuyên khoa, mã khoa hoặc bác sĩ"
                    }
                    aria-label={
                      directoryMode === "DOCTORS"
                        ? "Tìm bác sĩ"
                        : "Tìm chuyên khoa"
                    }
                    className="w-full bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400"
                  />
                </div>

                {directoryMode === "DOCTORS" && (
                  <select
                    value={selectedSpecialtyId}
                    onChange={(event) =>
                      setSelectedSpecialtyId(event.target.value)
                    }
                    aria-label="Lọc bác sĩ theo chuyên khoa"
                    className="min-h-12 w-full rounded-xl border border-slate-200 bg-white px-4 text-sm text-slate-700 outline-none transition focus:border-[#2B6CB0] focus:ring-2 focus:ring-[#2B6CB0]/20 md:w-64"
                  >
                    <option value={ALL_SPECIALTIES}>Tất cả chuyên khoa</option>
                    {specialties.map((specialty) => (
                      <option key={specialty.id} value={specialty.id}>
                        {specialty.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
              <p className="text-sm text-slate-500">
                Đang hiển thị{" "}
                <b className="text-[#0A5A84]">
                  {directoryMode === "SPECIALTIES"
                    ? `${list.length} chuyên khoa`
                    : `${filteredDoctors.length} bác sĩ`}
                </b>
              </p>
              {directoryMode === "DOCTORS" &&
                selectedSpecialtyId !== ALL_SPECIALTIES && (
                  <button
                    type="button"
                    onClick={() => setSelectedSpecialtyId(ALL_SPECIALTIES)}
                    className="text-sm font-semibold text-[#174A8F] underline-offset-4 hover:underline"
                  >
                    Bỏ lọc chuyên khoa
                  </button>
                )}
            </div>
          </div>
        </div>

        {loadError ? (
          <div
            role="alert"
            className="mt-6 rounded-2xl border border-red-100 bg-white px-6 py-8 text-center"
          >
            <p className="text-sm font-semibold text-slate-800">
              Không thể tải danh sách chuyên khoa và bác sĩ lúc này.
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
        ) : isLoading ? (
          <p className="mt-6 rounded-2xl bg-white px-6 py-10 text-center text-sm text-slate-500">
            Đang tải danh sách chuyên khoa và bác sĩ...
          </p>
        ) : directoryMode === "SPECIALTIES" ? (
          list.length === 0 ? (
            <div className="mt-6 rounded-2xl bg-white px-6 py-16 text-center shadow-[0_6px_24px_rgba(10,90,132,0.08)]">
              <p className="text-sm font-bold text-slate-800">
                Không tìm thấy chuyên khoa phù hợp
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Thử đổi từ khóa hoặc dùng gợi ý khoa khám bằng AI bên dưới.
              </p>
              <button
                type="button"
                onClick={() => setQuery("")}
                className="mt-5 rounded-full bg-[#0A5A84] px-6 py-2.5 text-xs font-bold text-white transition hover:bg-[#08486B]"
              >
                Xóa từ khóa
              </button>
            </div>
          ) : (
            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {list.map((specialty) => (
                <SpecialtyCard
                  key={specialty.id}
                  specialty={specialty}
                  doctors={doctorsBySpecialty.get(specialty.id) ?? []}
                />
              ))}
            </div>
          )
        ) : filteredDoctors.length === 0 ? (
          <div className="mt-6 rounded-2xl bg-white px-6 py-16 text-center shadow-[0_6px_24px_rgba(10,90,132,0.08)]">
            <p className="text-sm font-bold text-slate-800">
              {doctors.length === 0
                ? "Chưa có bác sĩ đang tiếp nhận"
                : "Không tìm thấy bác sĩ phù hợp"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Thử đổi từ khóa hoặc chọn một chuyên khoa khác.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setSelectedSpecialtyId(ALL_SPECIALTIES);
              }}
              className="mt-5 rounded-full bg-[#0A5A84] px-6 py-2.5 text-xs font-bold text-white transition hover:bg-[#08486B]"
            >
              Xóa bộ lọc
            </button>
          </div>
        ) : (
          <div className="mt-6 space-y-3">
            {filteredDoctors.map((doctor) => (
              <article
                key={doctor.id}
                className="patient-content-card grid gap-4 rounded-2xl bg-white p-4 transition hover:shadow-[0_12px_32px_rgba(10,90,132,0.12)] sm:grid-cols-[auto_1fr_auto] sm:items-center sm:p-5"
              >
                <div className="flex items-center gap-4">
                  {doctor.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={doctor.avatarUrl}
                      alt={doctor.user.fullName}
                      className="h-16 w-16 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#2B6CB0] to-[#0A5A84] text-lg font-extrabold text-white"
                    >
                      {getDoctorInitials(doctor.user.fullName)}
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#174A8F]">
                      {getDoctorTitle(doctor)}
                    </p>
                    <h3 className="mt-1 truncate text-base font-bold text-slate-900">
                      {doctor.user.fullName}
                    </h3>
                    <p className="mt-1 text-sm text-slate-600">
                      {doctor.specialty.name}
                    </p>
                  </div>
                </div>
                {doctor.specialty.roomCode && (
                  <p className="text-xs text-slate-500 sm:pl-2">
                    Phòng khám {doctor.specialty.roomCode}
                  </p>
                )}
                <Link
                  href={`/dat-lich?specialty=${encodeURIComponent(doctor.specialty.id)}&doctor=${encodeURIComponent(doctor.id)}`}
                  className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[#174A8F] px-5 text-sm font-bold text-white transition hover:bg-[#123E78] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#174A8F]"
                >
                  Đặt lịch khám
                </Link>
              </article>
            ))}
          </div>
        )}

        <div className="mt-10">
          <AiSymptomBanner specialties={specialties} />
        </div>

        <Journey />
        <ConciergeBar />
      </div>
    </section>
  );
}
