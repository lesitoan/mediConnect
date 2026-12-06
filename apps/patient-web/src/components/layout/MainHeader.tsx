"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { openAiChat } from "./aiChat";
import BrandLogo from "./BrandLogo";
import { PATIENT_NAV_ITEMS } from "./patientNavigation";
import { Menu, X } from "./icons";

export default function MainHeader() {
  const pathname = usePathname();
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <header className="border-b border-slate-100 bg-white shadow-sm">
      <div className="flex h-[68px] w-full items-center justify-between gap-4 px-4 sm:px-6 lg:px-10 2xl:px-16">
        {/* Logo */}
        <BrandLogo />

        <nav className="hidden flex-1 items-center justify-evenly px-3 lg:flex 2xl:px-10">
          {PATIENT_NAV_ITEMS.map((item) =>
            item.isAiTrigger ? (
              <button
                key={item.label}
                type="button"
                onClick={openAiChat}
                aria-haspopup="dialog"
                className="flex items-center gap-1 rounded-lg px-3 py-2 text-[13px] font-semibold uppercase text-slate-700 transition hover:bg-slate-50 hover:text-[#174A8F]"
              >
                {item.label}
              </button>
            ) : (
              <Link
                key={item.label}
                href={item.href}
                className={`flex items-center gap-1 rounded-lg px-3 py-2 text-[13px] font-semibold uppercase transition ${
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
            href="/login"
            className="hidden rounded-lg px-3 py-2 text-sm font-semibold text-[#174A8F] transition hover:bg-blue-50 lg:inline-flex"
          >
            Đăng nhập
          </Link>
          <Link
            href="/register"
            className="hidden rounded-lg bg-[#174A8F] px-3 py-2 text-sm font-semibold text-white transition hover:bg-[#123E78] lg:inline-flex"
          >
            Đăng ký
          </Link>
          <button
            type="button"
            aria-label="Mở menu"
            aria-expanded={isMobileOpen}
            aria-controls="guest-main-menu"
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
        <nav
          id="guest-main-menu"
          className="border-t border-slate-100 bg-white px-4 py-2 lg:hidden"
        >
          {PATIENT_NAV_ITEMS.map((item) => (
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
          <div className="grid grid-cols-2 gap-3 border-t border-slate-100 py-3 lg:hidden">
            <Link
              href="/login"
              onClick={() => setIsMobileOpen(false)}
              className="rounded-lg border border-[#174A8F] px-3 py-2.5 text-center text-sm font-semibold text-[#174A8F]"
            >
              Đăng nhập
            </Link>
            <Link
              href="/register"
              onClick={() => setIsMobileOpen(false)}
              className="rounded-lg bg-[#174A8F] px-3 py-2.5 text-center text-sm font-semibold text-white"
            >
              Đăng ký
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}