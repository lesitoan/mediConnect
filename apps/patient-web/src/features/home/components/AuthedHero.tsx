
"use client";

import Image from "next/image";
import Link from "next/link";

import {
  ArrowRight,
  BadgeCheck,
  CalendarCheck,
  FileText,
  History,
} from "@/components/layout/icons";

const QUICK_ACTIONS = [
  {
    title: "Hồ sơ điện tử",
    description: "Quản lý thông tin cá nhân, bệnh án và kết quả khám",
    href: "/ho-so-suc-khoe",
    icon: FileText,
  },
  {
    title: "Lịch sử khám / Lịch hẹn",
    description: "Xem lịch hẹn sắp tới và lịch sử khám chi tiết",
    href: "/lich-su-lich-hen",
    icon: History,
  },
];

function QuickActionCard({
  action,
}: {
  action: (typeof QUICK_ACTIONS)[number];
}) {
  const Icon = action.icon;

  const content = (
    <>
      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#EAF5FC] text-[#086084] transition-colors duration-300 group-hover:bg-[#DDF0FB]">
        <Icon className="h-7 w-7" />
      </span>

      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-extrabold leading-snug text-[#10213E] sm:text-base">
          {action.title}
        </span>

        <span className="mt-2 block text-[12px] leading-relaxed text-[#627184] sm:text-[13px]">
          {action.description}
        </span>
      </span>

      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F0F7FC] text-[#0A5A84] transition-all duration-300 group-hover:translate-x-1 group-hover:bg-[#DCEFFA]">
        <ArrowRight className="h-4 w-4" />
      </span>
    </>
  );

  const className =
    "group flex min-h-[120px] w-full items-center gap-4 rounded-[22px] border border-white bg-white px-5 py-4 text-left shadow-[0_8px_28px_rgba(20,73,112,0.055)] transition-all duration-300 hover:-translate-y-1 hover:border-[#D4EAF6] hover:shadow-[0_14px_35px_rgba(20,73,112,0.13)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A5A84] sm:min-h-[128px] sm:px-6";

  return (
    <Link href={action.href} className={className}>
      {content}
    </Link>
  );
}

export default function AuthedHero() {
  return (
    <section className="relative isolate overflow-hidden bg-gradient-to-b from-[#EAF4FE] via-[#EAF5FF] to-[#E5F2FD]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-40 top-[290px] h-[460px] w-[460px] rounded-full bg-[#D3EAFD]/60 blur-3xl"
      />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-28 top-8 h-[360px] w-[360px] rounded-full bg-[#D5EAFC]/70 blur-3xl"
      />

      <div className="relative z-10 mx-auto w-full max-w-[90rem] px-5 pb-12 pt-12 sm:px-8 lg:px-12 lg:pb-16 lg:pt-14 2xl:px-14">
        <div className="grid items-center gap-10 lg:grid-cols-[1.03fr_1fr] lg:gap-12 xl:gap-16">
          <div className="min-w-0">
            <div className="inline-flex max-w-full items-center gap-2 rounded-full border border-[#D8EAF6] bg-white/75 px-4 py-2 text-[12px] font-bold text-[#095678] shadow-[0_2px_10px_rgba(27,93,137,0.035)] sm:text-[13px]">
              <BadgeCheck className="h-4 w-4 shrink-0" />
              <span>Phòng khám đa chuyên khoa MediConnect</span>
            </div>

            <h1 className="mt-7 max-w-[710px] text-[34px] font-extrabold leading-[1.19] tracking-[-0.035em] text-[#0C1934] sm:text-[43px] lg:text-[44px] xl:text-[49px] 2xl:text-[52px]">
              Đặt lịch khám và theo dõi hồ sơ sức khỏe{" "}
              <span className="text-[#2B6CB0]">trên MediConnect</span>
            </h1>

            <p className="mt-5 max-w-[660px] text-[15px] leading-[1.8] text-[#526173] sm:text-[16px] lg:text-[16px]">
              Tra cứu chuyên khoa, bác sĩ và lịch trống; đặt lịch trực tuyến,
              theo dõi lịch hẹn và hồ sơ sức khỏe trên cùng một nền tảng.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-5">
              <Link
                href="/dat-lich"
                className="inline-flex min-h-[52px] items-center justify-center gap-3 rounded-full bg-[#174A8F] px-7 py-3 text-[14px] font-bold text-white shadow-[0_6px_15px_rgba(23,74,143,0.17)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#123E78] hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A5A84]"
              >
                <CalendarCheck className="h-5 w-5" />
                Đặt lịch khám trực tuyến
              </Link>

              <Link
                href="/chuyen-khoa"
                className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-[#075A7D] transition hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A5A84]"
              >
                Tìm chuyên khoa
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-[700px] lg:mx-0">
            <div
              aria-hidden="true"
              className="absolute -right-8 -top-8 h-44 w-44 rounded-full bg-[#D5EBFB]/80"
            />

            <div className="relative aspect-[1.37/1] w-full overflow-hidden rounded-[30px] border border-white/80 bg-[#D9ECF2] shadow-[0_22px_55px_rgba(23,103,150,0.10)] sm:aspect-[1.46/1] lg:aspect-[1.30/1] xl:aspect-[1.42/1]">
              <Image
                src="/images/home/hero-authed.png"
                alt="Bác sĩ MediConnect tư vấn và trao đổi với bệnh nhân tại phòng khám"
                fill
                priority
                sizes="(min-width: 1536px) 670px, (min-width: 1024px) 48vw, 100vw"
                className="object-cover object-center"
              />
            </div>
          </div>
        </div>

        <div className="mt-8 grid w-full grid-cols-1 gap-3 sm:grid-cols-2 lg:mt-10 lg:gap-4">
          {QUICK_ACTIONS.map((action) => (
            <QuickActionCard key={action.title} action={action} />
          ))}
        </div>
      </div>
    </section>
  );
}
