import Image from "next/image";
import Link from "next/link";
import {
  CalendarCheck,
  PhoneCall,
} from "@/components/layout/icons";

export default function AppDownloadSection() {
  return (
    <section className="bg-white pb-16">
      <div className="patient-page-container">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#2B6CB0] via-[#1F5AA0] to-[#174A8F] px-6 py-10 shadow-lg md:px-12 md:py-14">
          <div className="grid items-center gap-8 lg:grid-cols-[1.1fr_1fr] lg:gap-10">
            <div>
              <span className="inline-flex rounded-full border border-white/30 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white">
                Ứng dụng di động: Sắp ra mắt
              </span>

              <h2 className="mt-4 max-w-xl text-2xl font-extrabold leading-tight text-white sm:text-3xl">
                Quản lý lịch khám và hồ sơ trên MediConnect
              </h2>
              <p className="mt-4 max-w-lg text-sm leading-relaxed text-white/90">
                Hiện bạn có thể đặt lịch và theo dõi thông tin khám trên cổng
                bệnh nhân. Ứng dụng di động sẽ được giới thiệu khi sẵn sàng phát
                hành.
              </p>

              <div className="mt-7 flex flex-wrap gap-3">
                <Link
                  href="/dat-lich"
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-white px-5 py-3 text-sm font-bold text-[#174A8F] transition hover:bg-blue-50"
                >
                  <CalendarCheck className="h-4 w-4" />
                  Đặt lịch khám
                </Link>
                <a
                  href="tel:1900986868"
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/30 bg-white/15 px-5 py-3 text-sm font-bold text-white transition hover:bg-white/25"
                >
                  <PhoneCall className="h-4 w-4" />
                  Gọi tổng đài
                </a>
              </div>
            </div>

            <div className="relative mx-auto w-full max-w-md lg:max-w-none">
              <div className="relative aspect-[16/10] overflow-hidden rounded-2xl shadow-2xl ring-4 ring-white/20">
                <Image
                  src="/images/app/app-bg.png"
                  alt="Minh họa sử dụng MediConnect trên điện thoại"
                  fill
                  sizes="(min-width: 1024px) 40vw, 100vw"
                  className="object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
