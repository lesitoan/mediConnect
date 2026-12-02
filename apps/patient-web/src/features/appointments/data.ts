export type ApptKind =
  | "confirmed"
  | "followup"
  | "pending"
  | "waiting-payment"
  | "completed"
  | "incomplete"
  | "no-show"
  | "skipped"
  | "cancelled";

export type Appointment = {
  id?: string;
  appointmentSlotId?: string;
  doctorId?: string;
  startsAt?: string;
  code: string;
  kind: ApptKind;
  daysFromNow: number; // âm = đã qua
  time: string; // "HH:mm"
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
  rescheduleCount?: number; // số lần đã đổi lịch (SRS: tối đa 2 lần/lịch)
  consultationId?: string;
  hasReview?: boolean;
  isPaid?: boolean;
};

// TODO: thay bằng API lấy lịch hẹn của chính bệnh nhân đang đăng nhập (UC06)
export const MOCK_APPOINTMENTS: Appointment[] = [
  {
    code: "MDC-2025-9930",
    kind: "confirmed",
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
    kind: "followup",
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
    kind: "cancelled",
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
