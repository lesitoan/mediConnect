import { Clock, MapPin, PhoneCall } from "@/components/layout/icons";

function IconBox({ children }: { children: React.ReactNode }) {
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white">
      {children}
    </span>
  );
}

export default function HeroInfoBar() {
  return (
    <div className="rounded-2xl bg-gradient-to-r from-[#2B6CB0]/95 to-[#174A8F]/95 p-3.5 shadow-xl ring-1 ring-white/10 backdrop-blur md:px-8 md:py-4">
      <div className="grid gap-4 md:grid-cols-3 md:items-center md:gap-0">
        <div className="flex items-center gap-3 md:pr-6">
          <IconBox>
            <PhoneCall className="h-6 w-6" />
          </IconBox>
          <div className="leading-tight text-white">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-white/80">
              Hotline tư vấn
            </p>
            <a href="tel:1900986868" className="text-lg font-extrabold sm:text-xl">
              1900 986 868
            </a>
            <p className="text-[11px] text-white/80">
              Cấp cứu 24/7:{" "}
              <a href="tel:19008896" className="font-bold text-white">
                1900 8896
              </a>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 md:border-l md:border-white/20 md:px-6">
          <IconBox>
            <Clock className="h-6 w-6" />
          </IconBox>
          <div className="leading-tight text-white">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-white/80">
              Giờ làm việc
            </p>
            <p className="text-sm font-bold">
              Thứ 2 - Chủ nhật: 08:00 - 18:00
            </p>
            <p className="text-[11px] text-white/80">
              Nghỉ trưa: 12:00 - 13:00
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 md:border-l md:border-white/20 md:px-6">
          <IconBox>
            <MapPin className="h-6 w-6" />
          </IconBox>
          <div className="leading-tight text-white">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-white/80">
              Địa chỉ trụ sở
            </p>
            <p className="text-sm font-bold">216 Nguyễn Công Trứ</p>
            <p className="text-[11px] text-white/80">
              An Hải Bắc, Sơn Trà, TP Đà Nẵng
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}