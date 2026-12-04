"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { openAiChat } from "./aiChat";
import { Menu, Search, X } from "./icons";

type NavItem = {
  label: string;
  href: string;
  isAiTrigger?: boolean;
};

const NAV_ITEMS: NavItem[] = [
  { label: "Trang chủ", href: "/" },
  { label: "Chuyên khoa", href: "/chuyen-khoa" },
  { label: "Đặt lịch khám", href: "/dat-lich" },
  { label: "Hướng dẫn", href: "/huong-dan" },
  { label: "Trợ lý AI", href: "#ai-assistant", isAiTrigger: true },
];

export default function MainHeader() {
  const pathname = usePathname();
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <div className="border-b border-slate-100 bg-white shadow-sm">
      <div className="flex h-[72px] w-full items-center justify-between gap-4 px-4 sm:px-6 lg:px-10 2xl:px-16">
        {/* Logo */}
        <Link href="/" className="flex shrink-0 items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-[#2B6CB0] to-[#174A8F] shadow">
            <span className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-white text-xs font-bold text-white">
              C
            </span>
          </span>
          <span className="leading-tight">
            <span className="flex items-center gap-2">
              <span className="text-xl font-extrabold tracking-wide text-[#174A8F]">
                MEDICONNECT
              </span>
              <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-700">
                Clinic
              </span>
            </span>
            <span className="hidden text-[11px] font-medium text-slate-500 sm:block">
              Y ĐỨC HÀNG ĐẦU · NHIỆM MÀU CUỘC SỐNG
            </span>
          </span>
        </Link>

        <nav className="hidden flex-1 items-center justify-evenly px-4 lg:flex 2xl:px-10">
          {NAV_ITEMS.map((item) =>
            item.isAiTrigger ? (
              <button
                key={item.label}
                type="button"
                onClick={openAiChat}
                aria-haspopup="dialog"
                className="flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-semibold uppercase text-slate-700 transition hover:bg-slate-50 hover:text-[#174A8F]"
              >
                {item.label}
              </button>
            ) : (
              <Link
                key={item.label}
                href={item.href}
                className={`flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-semibold uppercase transition ${
                  isActive(item.href)
                    ? "bg-blue-50 text-[#174A8F]"
                    : "text-slate-700 hover:bg-slate-50 hover:text-[#174A8F]"
                }`}
              >
                {item.label}
              </Link>
            ),
          )}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <Link
            href="/chuyen-khoa#list"
            aria-label="Tìm chuyên khoa và bác sĩ"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 text-slate-700 transition hover:bg-slate-50"
          >
            <Search className="h-4 w-4" />
          </Link>

          <button
            type="button"
            aria-label="Mở menu"
            onClick={() => setIsMobileOpen((v) => !v)}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 text-slate-700 lg:hidden"
          >
            {isMobileOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </button>
        </div>
      </div>

      {isMobileOpen && (
        <nav className="border-t border-slate-100 bg-white px-4 py-2 lg:hidden">
          {NAV_ITEMS.map((item) => (
            <div
              key={item.label}
              className="border-b border-slate-50 last:border-0"
            >
              {item.isAiTrigger ? (
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileOpen(false);
                    openAiChat();
                  }}
                  className="block w-full py-3 text-left text-sm font-semibold uppercase text-slate-700"
                >
                  {item.label}
                </button>
              ) : (
                <Link
                  href={item.href}
                  onClick={() => setIsMobileOpen(false)}
                  className={`block py-3 text-sm font-semibold uppercase ${
                    isActive(item.href) ? "text-[#174A8F]" : "text-slate-700"
                  }`}
                >
                  {item.label}
                </Link>
              )}
            </div>
          ))}
        </nav>
      )}
    </div>
  );
}