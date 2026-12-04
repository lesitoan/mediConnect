import Link from "next/link";
import { Ambulance, IdCard, Lock, PhoneCall } from "./icons";

export default function TopBar() {
  return (
    <div className="bg-[#174A8F] text-white">
      <div className="flex h-10 w-full items-center justify-between px-4 text-sm sm:px-6 lg:px-10 2xl:px-16">
        <div className="flex items-center gap-5">
          <div className="flex items-center gap-2">
            <PhoneCall className="h-4 w-4" />
            <span className="hidden sm:inline">Hotline:</span>
            <a href="tel:1900986868" className="font-bold">
              1900 986 868
            </a>
          </div>

          <span className="hidden h-4 w-px bg-white/30 md:block" />

          <div className="hidden items-center gap-2 md:flex">
            <Ambulance className="h-4 w-4" />
            <span>Cấp cứu 24/7:</span>
            <a href="tel:19008896" className="font-bold">
              1900 8896
            </a>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <Link
            href="/login"
            className="flex items-center gap-1.5 transition hover:text-white/80"
          >
            <Lock className="h-4 w-4" />
            <span>Đăng nhập</span>
          </Link>

          <span className="h-4 w-px bg-white/30" />

          <Link
            href="/register"
            className="flex items-center gap-1.5 transition hover:text-white/80"
          >
            <IdCard className="h-4 w-4" />
            <span>Đăng ký</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
