import type { ExaminationStatus } from "./types/examinationTypes";
import { QUEUE_STATUS_PRESENTATION } from "@/features/queues/constants";

export const EXAMINATION_STATUS: Record<
  ExaminationStatus,
  { label: string; className: string }
> = {
  CALLED: {
    label: QUEUE_STATUS_PRESENTATION.CALLED.label,
    className: "bg-primary-light text-primary",
  },
  IN_PROGRESS: {
    label: QUEUE_STATUS_PRESENTATION.IN_CONSULTATION.label,
    className: "bg-success-bg text-success",
  },
  WAITING_RESULTS: {
    label: "Chờ kết quả CLS",
    className: "bg-primary-light text-primary",
  },
  PAUSED: { label: "Tạm dừng", className: "bg-warning-bg text-warning" },
  WAITING_PAYMENT: {
    label: "Chờ thanh toán",
    className: "bg-warning-bg text-warning",
  },
  INCOMPLETE: {
    label: "Chưa hoàn chỉnh",
    className: "bg-warning-bg text-warning",
  },
  COMPLETED: { label: "Hoàn tất", className: "bg-neutral-bg text-muted" },
};

export const EXAMINATION_FILTERS = {
  visit: "",
  search: "",
  status: "ALL",
  date: "",
  page: 1,
  pageSize: 7,
};

export const ALLERGY_DETAILS =
  "Tiền sử sốc phản vệ độ II, phù mạch (Quincke) & mày đay lan tỏa năm 2021. Tuyệt đối chống chỉ định kháng sinh nhóm Beta-lactam.";
