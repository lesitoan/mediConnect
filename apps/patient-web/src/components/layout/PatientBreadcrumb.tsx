"use client";

import Link from "next/link";
import { ChevronRight, Home } from "@/components/layout/icons";

export type PatientBreadcrumbPage =
  | "booking"
  | "profile"
  | "health-record"
  | "appointments"
  | "specialties";

const PAGE_LABELS: Record<PatientBreadcrumbPage, string> = {
  booking: "Đặt lịch khám",
  profile: "Hồ sơ cá nhân",
  "health-record": "Hồ sơ sức khỏe",
  appointments: "Lịch sử & Lịch hẹn",
  specialties: "Khám phá chuyên khoa",
};

type BreadcrumbLabelProps =
  | { currentPage: PatientBreadcrumbPage; currentLabel?: never }
  | { currentPage?: never; currentLabel: string };

type PatientBreadcrumbProps = BreadcrumbLabelProps & {
  ancestors?: Array<{ label: string; href?: string }>;
};

export default function PatientBreadcrumb(props: PatientBreadcrumbProps) {
  const currentLabel = props.currentPage
    ? PAGE_LABELS[props.currentPage]
    : props.currentLabel;
  const ancestors = props.ancestors ?? [];

  return (
    <nav
      aria-label="Breadcrumb"
      className="sticky top-[110px] z-40 w-full border-b border-[#D7E8F4] bg-[#EAF3FD]"
    >
      <div className="patient-page-container flex h-10 items-center overflow-x-auto">
        <ol className="flex min-w-max items-center gap-2 whitespace-nowrap text-xs text-[#63768A] sm:text-[13px]">
          <li>
            <Link
              href="/"
              className="inline-flex items-center gap-2 font-medium transition hover:text-[#174A8F]"
            >
              <Home className="h-4 w-4" />
              Trang chủ
            </Link>
          </li>
          {ancestors.map((ancestor) => (
            <li
              key={ancestor.label}
              className="flex items-center gap-2"
            >
              <ChevronRight
                aria-hidden="true"
                className="h-3.5 w-3.5 text-[#9AACBC]"
              />
              {ancestor.href ? (
                <Link
                  href={ancestor.href}
                  className="font-medium transition hover:text-[#174A8F]"
                >
                  {ancestor.label}
                </Link>
              ) : (
                <span>{ancestor.label}</span>
              )}
            </li>
          ))}
          <li className="flex items-center gap-2">
            <ChevronRight
              aria-hidden="true"
              className="h-3.5 w-3.5 text-[#9AACBC]"
            />
            <span aria-current="page" className="font-bold text-[#174A8F]">
              {currentLabel}
            </span>
          </li>
        </ol>
      </div>
    </nav>
  );
}
