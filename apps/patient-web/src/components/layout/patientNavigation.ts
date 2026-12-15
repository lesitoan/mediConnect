export type PatientNavigationItem = {
  label: string;
  href: string;
  isAiTrigger?: boolean;
};

export const PATIENT_NAV_ITEMS: readonly PatientNavigationItem[] = [
  { label: "Trang chủ", href: "/" },
  { label: "Chuyên khoa", href: "/chuyen-khoa" },
  { label: "Đặt lịch khám", href: "/dat-lich" },
  { label: "Hướng dẫn", href: "/huong-dan" },
  { label: "Trợ lý AI", href: "#ai-assistant", isAiTrigger: true },
];
