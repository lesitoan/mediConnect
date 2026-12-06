"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { watchSessionIdle } from "@/features/auth/sessionActivity";
import { clearSession, type SessionUser } from "@/features/auth/useAuth";
import { logoutPatient } from "@/features/auth/services/authService";
import NotificationsBell from "@/features/notifications/components/NotificationsBell";
import { openAiChat } from "./aiChat";
import BrandLogo from "./BrandLogo";
import { PATIENT_NAV_ITEMS } from "./patientNavigation";
import { Ambulance, ChevronDown, LogOut, Menu, PhoneCall, X } from "./icons";

const NAV_ITEMS = PATIENT_NAV_ITEMS;

// Khung full chiều ngang, chỉ chừa lề nhỏ hai bên
const wrap = "w-full px-4 sm:px-6 lg:px-10 2xl:px-16";

const linkCls = (active: boolean) =>
  `whitespace-nowrap rounded-lg px-2.5 py-2 text-xs font-semibold uppercase transition ${
    active
      ? "bg-blue-50 text-[#174A8F]"
      : "text-slate-700 hover:bg-slate-50 hover:text-[#174A8F]"
  }`;

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase();
}

export default function AuthedHeader({ user }: { user: SessionUser }) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(
    () =>
      watchSessionIdle(() => {
        const nextPath = encodeURIComponent(
          window.location.pathname + window.location.search,
        );
        void logoutPatient()
          .catch(() => undefined)
          .finally(() => {
            clearSession();
            window.location.replace(`/login?next=${nextPath}`);
          });
      }),
    [],
  );

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  const handleLogout = async () => {
    try {
      await logoutPatient();
    } finally {
      clearSession();
    }
    setMenuOpen(false);
    router.push("/");
  };

  return (
    <div className="sticky top-0 z-50">
      {/* Thanh trên */}
      <div className="border-b border-[#123E78] bg-[#174A8F]">
        <div className={`${wrap} flex h-10 items-center text-sm text-white`}>
          <div className="flex items-center gap-5">
            <span className="flex items-center gap-1.5">
              <PhoneCall className="h-3.5 w-3.5 text-white" />
              <span className="hidden sm:inline">Hotline:</span>
              <a href="tel:1900986868" className="font-bold text-white">
                1900 986 868
              </a>
            </span>
            <span className="hidden items-center gap-1.5 md:flex">
              <Ambulance className="h-4 w-4 text-white" />
              Cấp cứu 24/7:
              <a href="tel:19008896" className="font-bold text-white">
                1900 8896
              </a>
            </span>
          </div>
        </div>
      </div>

      {/* Thanh chính */}
      <header className="border-b border-slate-100 bg-white shadow-sm">
        <div
          className={`${wrap} flex h-[68px] items-center justify-between gap-4`}
        >
          <BrandLogo />

          {/* Menu giữa: flex-1 + justify-evenly để dàn đều */}
          <nav className="hidden flex-1 items-center justify-evenly gap-1 px-1 lg:flex 2xl:gap-3 2xl:px-6">
            {NAV_ITEMS.map((item) =>
              item.isAiTrigger ? (
                <button
                  key={item.href}
                  type="button"
                  onClick={openAiChat}
                  aria-haspopup="dialog"
                  className={linkCls(false)}
                >
                  {item.label}
                </button>
              ) : (
                <Link
                  key={item.href}
                  href={item.href}
                  className={linkCls(isActive(item.href))}
                >
                  {item.label}
                </Link>
              ),
            )}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <NotificationsBell />

            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((value) => !value)}
                aria-label={`Tài khoản: ${user.fullName}`}
                className="flex items-center gap-2 rounded-full text-slate-700"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#2B6CB0] to-[#0A5A84] text-[11px] font-bold text-white ring-2 ring-[#D7E8F4]">
                  {initials(user.fullName)}
                </span>
                <span className="hidden max-w-36 text-left leading-tight sm:block">
                  <span className="block truncate text-[11px] font-bold text-slate-800">
                    {user.fullName}
                  </span>
                  <span className="block truncate text-[10px] font-medium text-slate-500">
                    {user.pid ?? "Tài khoản bệnh nhân"}
                  </span>
                </span>
                <ChevronDown className="hidden h-3.5 w-3.5 text-slate-500 sm:block" />
              </button>

              {menuOpen && (
                <>
                  <button
                    type="button"
                    aria-label="Đóng menu tài khoản"
                    className="fixed inset-0 z-40 cursor-default"
                    onClick={() => setMenuOpen(false)}
                  />
                  <div
                    role="menu"
                    className="absolute right-0 top-full z-50 mt-2 w-56 rounded-xl border border-slate-100 bg-white p-2 shadow-lg"
                  >
                    <Link
                      href="/ho-so-ca-nhan"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="block rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-blue-50 hover:text-[#0A5A84]"
                    >
                      Hồ sơ cá nhân
                    </Link>
                    <Link
                      href="/lich-su-lich-hen"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="block rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-blue-50 hover:text-[#0A5A84]"
                    >
                      Lịch sử &amp; Lịch hẹn
                    </Link>
                    <Link
                      href="/hoa-don"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="block rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-blue-50 hover:text-[#0A5A84]"
                    >
                      Hóa đơn đã thanh toán
                    </Link>
                    <Link
                      href="/ho-so-suc-khoe"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="block rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-blue-50 hover:text-[#0A5A84]"
                    >
                      Hồ sơ sức khỏe
                    </Link>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50"
                    >
                      <LogOut className="h-4 w-4" />
                      Đăng xuất
                    </button>
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              aria-label="Mở menu"
              aria-expanded={mobileOpen}
              aria-controls="patient-main-menu"
              onClick={() => setMobileOpen((v) => !v)}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 text-slate-700 lg:hidden"
            >
              {mobileOpen ? (
                <X className="h-5 w-5" />
              ) : (
                <Menu className="h-5 w-5" />
              )}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <nav
            id="patient-main-menu"
            className="border-t border-slate-100 bg-white px-4 py-2 lg:hidden"
          >
            {NAV_ITEMS.map((item) =>
              item.isAiTrigger ? (
                <button
                  key={item.href}
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    openAiChat();
                  }}
                  className="block w-full border-b border-slate-50 py-3 text-left text-sm font-semibold text-slate-700"
                >
                  {item.label}
                </button>
              ) : (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`block border-b border-slate-50 py-3 text-sm font-semibold last:border-0 ${
                    isActive(item.href) ? "text-[#0A5A84]" : "text-slate-700"
                  }`}
                >
                  {item.label}
                </Link>
              ),
            )}
          </nav>
        )}
      </header>
    </div>
  );
}
