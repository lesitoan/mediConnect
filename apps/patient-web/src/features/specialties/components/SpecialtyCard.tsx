import Link from "next/link";
import type { PublicDoctor } from "@/features/providers/services/providersService";
import type { PublicSpecialty } from "../services/specialtiesService";
import SpecialtyIcon from "./SpecialtyIcon";

export default function SpecialtyCard({
  specialty,
  doctors,
}: {
  specialty: PublicSpecialty;
  doctors: PublicDoctor[];
}) {
  return (
    <article className="patient-content-card flex flex-col overflow-hidden rounded-2xl bg-white transition duration-200 hover:-translate-y-1 hover:shadow-[0_12px_32px_rgba(10,90,132,0.14)]">
      <div className="h-1.5 bg-[#0A5A84]" />
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-2">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-[#0A5A84]">
            <SpecialtyIcon name={specialty.name} className="h-5 w-5" />
          </span>
          <span className="rounded-full bg-blue-100 px-3 py-1 text-[9px] font-bold text-[#0A5A84]">
            {specialty.code}
          </span>
        </div>

        <h3 className="mt-4 text-lg font-extrabold leading-snug text-slate-900">
          {specialty.name}
        </h3>

        <p className="mt-2 line-clamp-2 min-h-10 text-sm leading-relaxed text-slate-600">
          {specialty.description || "Thông tin giới thiệu chưa được cập nhật."}
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-100 pt-3 text-xs text-slate-600">
          {specialty.roomCode && (
            <p>
              Phòng <span className="font-semibold">{specialty.roomCode}</span>
            </p>
          )}
          <p>
            <span className="font-semibold">{doctors.length}</span> bác sĩ
            đang hoạt động
          </p>
        </div>

        <div className="mt-auto pt-4">
          <Link
            href={`/dat-lich?specialty=${encodeURIComponent(specialty.id)}`}
            className="block rounded-lg bg-[#174A8F] py-2.5 text-center text-sm font-bold text-white transition hover:bg-[#123E78] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#174A8F]"
          >
            Đặt lịch khám
          </Link>
        </div>
      </div>
    </article>
  );
}
