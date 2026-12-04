import Link from "next/link";
import {
  BadgeCheck,
  ChevronRight,
  Clock,
  Mail,
  MapPin,
  PhoneCall,
  Shield,
} from "./icons";

const MEDICAL_LINKS = [
  { label: "Danh sách chuyên khoa", href: "/chuyen-khoa" },
  { label: "Đặt lịch khám trực tuyến", href: "/dat-lich" },
  { label: "Lịch sử khám & Lịch hẹn", href: "/lich-su-lich-hen" },
  { label: "Hồ sơ sức khỏe", href: "/ho-so-suc-khoe" },
  { label: "Hồ sơ cá nhân", href: "/ho-so-ca-nhan" },
];

const SUPPORT_LINKS = [
  { label: "Hướng dẫn quy trình khám", href: "/huong-dan" },
  { label: "Điều khoản chia sẻ hồ sơ", href: "/dieu-khoan-chia-se-ho-so" },
  { label: "Chính sách bảo mật", href: "/chinh-sach-bao-mat" },
  { label: "Điều khoản sử dụng", href: "/dieu-khoan" },
];

const LEGAL_LINKS = [
  { label: "Chính sách bảo mật", href: "/chinh-sach-bao-mat" },
  { label: "Điều khoản sử dụng", href: "/dieu-khoan" },
  { label: "Chia sẻ hồ sơ", href: "/dieu-khoan-chia-se-ho-so" },
];

const WRAP_CLASS = "w-full px-4 sm:px-6 lg:px-10 2xl:px-16";

function LinkList({ items }: { items: { label: string; href: string }[] }) {
  return (
    <ul className="mt-5 space-y-3">
      {items.map((item) => (
        <li key={item.href}>
          <Link
            href={item.href}
            className="group flex items-center gap-1.5 text-sm text-slate-600 transition hover:text-[#174A8F]"
          >
            <ChevronRight className="h-3.5 w-3.5 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-[#174A8F]" />
            {item.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-[#F6F9FE]">
      <div className={`${WRAP_CLASS} pb-6 pt-14`}>
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_1.1fr] lg:gap-12 2xl:gap-20">
          <div>
            <Link href="/" className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#174A8F] text-white shadow">
                <span className="flex h-6 w-6 items-center justify-center rounded-[5px] border-2 border-white text-base font-bold leading-none">
                  +
                </span>
              </span>
              <span className="text-xl font-extrabold tracking-wide text-[#174A8F]">
                MEDICONNECT
              </span>
            </Link>

            <p className="mt-5 max-w-sm text-xs leading-relaxed text-slate-600">
              Hệ thống phòng khám đa chuyên khoa MediConnect tập trung vào chất
              lượng khám chữa bệnh chuyên sâu và ứng dụng công nghệ hiện đại.
            </p>

            <ul className="mt-5 space-y-3 text-xs text-slate-600">
              <li className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#174A8F]" />
                216 Nguyễn Công Trứ, An Hải Bắc, Sơn Trà, TP Đà Nẵng
              </li>
              <li className="flex items-center gap-2.5">
                <PhoneCall className="h-4 w-4 shrink-0 text-[#174A8F]" />
                <a href="tel:1900986868">Tổng đài: 1900 986 868</a>
              </li>
              <li className="flex items-center gap-2.5">
                <Mail className="h-4 w-4 shrink-0 text-[#174A8F]" />
                <a href="mailto:contact@mediconnect.vn">
                  contact@mediconnect.vn
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-lg font-bold text-slate-900">Dịch Vụ Y Tế</h3>
            <LinkList items={MEDICAL_LINKS} />
          </div>

          <div>
            <h3 className="text-lg font-bold text-slate-900">
              Hỗ Trợ &amp; Quy Định
            </h3>
            <LinkList items={SUPPORT_LINKS} />
          </div>

          <div>
            <h3 className="text-lg font-bold text-slate-900">
              Giờ Làm Việc &amp; Chứng Nhận
            </h3>
            <ul className="mt-5 space-y-2.5 text-xs text-slate-600">
              <li className="flex items-center gap-2">
                <Clock className="h-3.5 w-3.5 shrink-0 text-[#174A8F]" />
                <span>Buổi sáng: 08:00 - 12:00</span>
              </li>
              <li className="flex items-center gap-2">
                <Clock className="h-3.5 w-3.5 shrink-0 text-[#174A8F]" />
                <span>Buổi chiều: 13:00 - 18:00</span>
              </li>
              <li className="flex items-center gap-2">
                <PhoneCall className="h-3.5 w-3.5 shrink-0 text-red-600" />
                <a href="tel:19008896" className="font-bold text-red-600">
                  Cấp cứu 24/7: 1900 8896
                </a>
              </li>
            </ul>

            <div className="mt-5 flex flex-wrap gap-3">
              <span className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-[10px] font-bold uppercase leading-tight text-slate-700">
                <BadgeCheck className="h-4 w-4 text-[#2B6CB0]" />
                ISO
                <br />
                9001:2015
              </span>
              <span className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-[10px] font-bold uppercase leading-tight text-slate-700">
                <Shield className="h-4 w-4 text-[#2B6CB0]" />
                ISO
                <br />
                27799
              </span>
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-slate-200 pt-6 text-xs text-slate-500 md:flex-row md:items-center md:justify-between">
          <p>
            © {new Date().getFullYear()} MediConnect International Clinic. Bản
            quyền đã được bảo hộ.
          </p>
          <ul className="flex flex-wrap gap-x-6 gap-y-2 md:mr-0 lg:mr-24">
            {LEGAL_LINKS.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="transition hover:text-[#174A8F]"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </footer>
  );
}
