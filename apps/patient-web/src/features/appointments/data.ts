export type ApptKind =
  | "CONFIRMED"
  | "FOLLOWUP"
  | "PENDING_RESOLUTION"
  | "CHECKED_IN"
  | "WAITING"
  | "CALLED"
  | "IN_CONSULTATION"
  | "WAITING_LAB"
  | "PAUSED"
  | "WAITING_PAYMENT"
  | "COMPLETED"
  | "INCOMPLETE"
  | "NO_SHOW"
  | "SKIPPED"
  | "OVERDUE"
  | "CANCELLED";

export const IN_CLINIC_APPOINTMENT_KINDS: ReadonlySet<ApptKind> = new Set([
  "CHECKED_IN",
  "WAITING",
  "CALLED",
  "IN_CONSULTATION",
  "WAITING_LAB",
  "PAUSED",
  "SKIPPED",
  "WAITING_PAYMENT",
]);

export const APPOINTMENT_STATUS_BADGE: Record<
  ApptKind,
  { label: string; className: string }
> = {
  CONFIRMED: {
    label: "Đã xác nhận",
    className: "bg-blue-50 text-[#0A5A84]",
  },
  FOLLOWUP: {
    label: "Lịch tái khám",
    className: "bg-blue-50 text-[#0A5A84]",
  },
  PENDING_RESOLUTION: {
    label: "Chờ xử lý lịch",
    className: "bg-amber-50 text-amber-700",
  },
  CHECKED_IN: {
    label: "Đã tiếp nhận",
    className: "bg-sky-50 text-sky-700",
  },
  WAITING: {
    label: "Đang chờ khám",
    className: "bg-sky-50 text-sky-700",
  },
  CALLED: {
    label: "Đang gọi vào khám",
    className: "bg-indigo-50 text-indigo-700",
  },
  IN_CONSULTATION: {
    label: "Đang khám",
    className: "bg-emerald-50 text-emerald-700",
  },
  WAITING_LAB: {
    label: "Chờ kết quả CLS",
    className: "bg-violet-50 text-violet-700",
  },
  PAUSED: {
    label: "Tạm dừng khám",
    className: "bg-amber-50 text-amber-700",
  },
  WAITING_PAYMENT: {
    label: "Chờ thanh toán",
    className: "bg-amber-50 text-amber-700",
  },
  COMPLETED: {
    label: "Đã hoàn thành",
    className: "bg-emerald-50 text-emerald-700",
  },
  INCOMPLETE: {
    label: "Chưa hoàn tất",
    className: "bg-slate-100 text-slate-600",
  },
  NO_SHOW: {
    label: "Đã bỏ qua",
    className: "bg-rose-50 text-rose-700",
  },
  SKIPPED: {
    label: "Đã bỏ qua lượt",
    className: "bg-slate-100 text-slate-600",
  },
  OVERDUE: {
    label: "Quá giờ hẹn",
    className: "bg-slate-100 text-slate-600",
  },
  CANCELLED: {
    label: "Đã hủy",
    className: "bg-rose-50 text-rose-600",
  },
};

export type Appointment = {
  id?: string;
  appointmentSlotId?: string;
  doctorId?: string;
  startsAt?: string;
  code: string;
  kind: ApptKind;
  daysFromNow: number;
  time: string;
  bookedAt: string;
  doctor: {
    name: string;
    title: string;
    initials: string;
    specialty: string;
    rating?: number;
    reviews?: number;
  };
  room: string;
  feeLabel: string;
  fee: string;
  feeNote: string;
  note?: { label: string; text: string };
  queue?: string;
  phone: string;
  rescheduleCount?: number;
  consultationId?: string;
  hasReview?: boolean;
  isPaid?: boolean;
  invoiceId?: string;
  isLateCheckInWindow?: boolean;
  careSessionsSummary?: Array<{
    specialtyName: string;
    doctorName: string;
    room: string;
    kind: ApptKind;
    queue?: string;
    consultationId?: string;
  }>;
};

export const MOCK_APPOINTMENTS: Appointment[] = [
  {
    code: "MDC-2025-9930",
    kind: "CONFIRMED",
    daysFromNow: 3,
    time: "08:30",
    bookedAt: "18/10/2026",
    doctor: {
      name: "TS.BS Lê Quang Huy",
      title: "Trưởng khoa Nội Tiêu Hóa • BV Bạch Mai",
      initials: "LH",
      specialty: "Khoa Nội Tiêu Hóa",
      rating: 4.9,
      reviews: 428,
    },
    room: "Phòng 402, Tầng 4, Tòa A (Khu Chuyên Gia)",
    feeLabel: "Tạm ứng viện phí & BHYT:",
    fee: "450.000",
    feeNote: "Đã thanh toán (BHYT đúng tuyến)",
    note: {
      label: "Dặn dò y khoa:",
      text: "Nhịn ăn sáng tối thiểu 6 tiếng phục vụ xét nghiệm máu & nội soi. Mang kèm kết quả chụp chiếu trước đó nếu có.",
    },
    queue: "STT #04 (Dự kiến khám 08:35)",
    phone: "0912 *** 896",
  },
  {
    code: "MDC-2025-8842",
    kind: "FOLLOWUP",
    daysFromNow: 19,
    time: "14:00",
    bookedAt: "15/09/2026",
    doctor: {
      name: "PGS.TS Trần Mai Lan",
      title: "Cố vấn lâm sàng Viện Tim Mạch Quốc Gia",
      initials: "TL",
      specialty: "Khoa Tim Mạch",
      rating: 4.8,
      reviews: 310,
    },
    room: "Phòng 205, Tầng 2, Tòa A (Đa Chuyên Khoa)",
    feeLabel: "Viện phí tái khám:",
    fee: "350.000",
    feeNote: "Bảo lãnh BHYT tự động",
    note: {
      label: "Ghi chú đo huyết áp:",
      text: "Ghi nhật ký huyết áp sáng - tối trong 3 ngày trước khi đến khám và mang theo sổ theo dõi.",
    },
    phone: "0912 *** 896",
  },
  {
    code: "MDC-2025-5120",
    kind: "CANCELLED",
    daysFromNow: -40,
    time: "10:30",
    bookedAt: "10/08/2026",
    doctor: {
      name: "PGS.TS Trần Mai Lan",
      title: "Cố vấn lâm sàng Viện Tim Mạch Quốc Gia",
      initials: "TL",
      specialty: "Khoa Tim Mạch",
      rating: 4.8,
      reviews: 310,
    },
    room: "Phòng 205, Tầng 2, Tòa A",
    feeLabel: "Viện phí:",
    fee: "350.000",
    feeNote: "Đã hoàn tiền",
    phone: "0912 *** 896",
  },
];
