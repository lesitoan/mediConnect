
import type { Metadata } from "next";

import { Calendar } from "@/components/layout/icons";
import PatientBreadcrumb from "@/components/layout/PatientBreadcrumb";
import BookingForm from "@/features/booking/components/BookingForm";

export const metadata: Metadata = {
  title: "Đặt lịch khám | MediConnect",
  description:
    "Đặt lịch khám trực tuyến tại MediConnect, lựa chọn chuyên khoa, bác sĩ và thời gian phù hợp.",
};

export default function BookingPage() {
  return (
    <section className="patient-page">
      <PatientBreadcrumb currentPage="booking" />
      <div className="patient-page-container pb-16 pt-6 lg:pb-20 lg:pt-8">
        <div className="mb-6 flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#D6EBF7] bg-white text-[#08759A] shadow-[0_6px_20px_rgba(22,87,126,0.08)] sm:h-14 sm:w-14">
            <Calendar className="h-7 w-7" />
          </div>

          <div className="min-w-0">
            <h1 className="patient-page-title">
              Đặt lịch khám mới
            </h1>

            <p className="patient-page-description">
              Chọn chuyên khoa, bác sĩ và thời gian phù hợp cho buổi khám của bạn.
            </p>
          </div>
        </div>

        <BookingForm />
      </div>
    </section>
  );
}
