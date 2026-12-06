import {
  CHECK_IN_GRACE_MS,
  CLINIC_TIME_ZONE,
  formatClinicTime,
  getClinicDaysFromNow,
} from "@/lib/date/clinicDate";
import type { Appointment, ApptKind } from "../data";
import { authenticatedFetch } from "@/features/auth/services/authenticatedFetch";

const AVAILABILITY_PAGE_LIMIT = 100;

export type InvoicePaymentStatus =
  | "UNPAID"
  | "PARTIALLY_PAID"
  | "PAID"
  | "OVERPAID"
  | "PARTIALLY_REFUNDED"
  | "REFUNDED";

export type AvailabilitySlot = {
  id: string;
  startsAt: string;
  endsAt: string;
  doctor: {
    id: string;
    name: string;
    specialty: {
      id: string;
      name: string;
    };
  };
};

type AppointmentAvailabilityResponse = {
  total: number;
  items: Array<{
    id: string;
    startsAt: string;
    endsAt: string;
    doctor: {
      id: string;
      fullName: string;
      specialty: {
        id: string;
        name: string;
        roomCode: string;
      };
    };
  }>;
};

export type PatientAppointmentResponse = {
  id: string;
  appointmentCode: string;
  status: "CONFIRMED" | "PENDING_RESOLUTION" | "CANCELLED";
  rescheduleCount: number;
  createdAt: string;
  patient: { phone: string | null };
  careSessions: Array<{
    status: string;
    queueNumber: number | null;
    specialty: { name: string };
    consultation: {
      id: string;
      review: { id: string } | null;
    } | null;
    appointmentSlot: {
      id: string;
      startsAt: string;
      endsAt: string;
      doctorSchedule: {
        doctor: {
          id: string;
          qualification: string | null;
          user: { fullName: string };
          specialty: { name: string; roomCode: string };
        };
      };
    };
  }>;
  invoices: Array<{
    id: string;
    invoiceCode: string;
    consultationId: string | null;
    totalAmount: string;
    status: "OPEN" | "VOID";
    receivedAmount?: string | number;
    refundedAmount?: string | number;
    outstandingAmount?: string | number;
    overpaidAmount?: string | number;
    paymentStatus?: InvoicePaymentStatus;
    hasPendingReconciliation?: boolean;
    transactions: Array<{ amount: string }>;
  }>;
};

type ApiResponse<T> = {
  success: boolean;
  data: T;
};

export type ScheduleProposal = {
  id: string;
  reason: string | null;
  resolution: "REASSIGNED" | "RESCHEDULED" | "CANCELLED" | null;
  careSession: {
    appointment: { appointmentCode: string };
    appointmentSlot: {
      startsAt: string;
      endsAt: string;
      doctorSchedule: {
        doctor: {
          user: { fullName: string };
          specialty: { name: string };
        };
      };
    } | null;
  };
  reassignments: Array<{
    toSlot: {
      startsAt: string;
      endsAt: string;
      doctorSchedule: {
        doctor: {
          user: { fullName: string };
          specialty: { name: string };
        };
      };
    } | null;
  }>;
};

export class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

const API_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ||
  "http://localhost:4000/api/v1";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await authenticatedFetch(path, {
      ...init,
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...init?.headers,
      },
    });
  } catch {
    throw new Error(
      `Không thể kết nối API tại ${API_URL}. Hãy khởi động backend và kiểm tra cấu hình database.`,
    );
  }
  let payload:
    | (ApiResponse<T> & {
        message?: string | string[];
      })
    | null = null;
  try {
    payload = (await response.json()) as ApiResponse<T> & {
      message?: string | string[];
    };
  } catch {
    payload = null;
  }
  if (!response.ok) {
    const message = payload?.message
      ? Array.isArray(payload.message)
        ? payload.message.join(", ")
        : payload.message
      : "Không thể kết nối đến hệ thống";
    throw new ApiRequestError(message, response.status);
  }
  if (!payload) {
    throw new Error("Phản hồi từ máy chủ không hợp lệ.");
  }
  return payload.data;
}

export async function getAppointmentAvailability(
  date: string,
  doctorId?: string,
  specialtyId?: string,
  signal?: AbortSignal,
) {
  const slotMap = new Map<
    string,
    AppointmentAvailabilityResponse["items"][number]
  >();
  let page = 1;
  let total = 0;
  let fetchedCount = 0;

  do {
    const query = new URLSearchParams({
      date,
      page: String(page),
      limit: String(AVAILABILITY_PAGE_LIMIT),
    });
    if (doctorId) query.set("doctorId", doctorId);
    if (specialtyId) query.set("specialtyId", specialtyId);

    const response = await request<AppointmentAvailabilityResponse>(
      `/appointments/availability?${query}`,
      { signal },
    );
    if (!Number.isInteger(response.total) || response.total < 0) {
      throw new Error("API trả về tổng số khung giờ không hợp lệ.");
    }

    total = response.total;
    for (const item of response.items) {
      slotMap.set(item.id, item);
    }
    fetchedCount += response.items.length;

    if (response.items.length === 0 && fetchedCount < total) {
      throw new Error("API không trả đủ các trang khung giờ khám.");
    }

    page += 1;
  } while (fetchedCount < total);

  return Array.from(slotMap.values()).map(({ doctor, ...slot }) => ({
    ...slot,
    doctor: {
      id: doctor.id,
      name: doctor.fullName,
      specialty: {
        id: doctor.specialty.id,
        name: doctor.specialty.name,
      },
    },
  }));
}

export function bookAppointment(input: {
  appointmentSlotId: string;
  reason?: string;
}) {
  return request(`/me/appointments`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((part) => part[0] ?? "")
    .join("")
    .toUpperCase();
}

function formatPhone(phone: string | null): string {
  if (!phone) return "Chưa cập nhật";
  if (phone.length < 7) return phone;
  return `${phone.slice(0, 3)} *** ${phone.slice(-3)}`;
}

function resolveAppointmentKind(
  appointment: PatientAppointmentResponse,
  session: PatientAppointmentResponse["careSessions"][number] | undefined,
  startsAtDate: Date,
  now: Date,
): ApptKind {
  if (appointment.status === "CANCELLED") return "CANCELLED";

  switch (session?.status) {
    case "IN_CONSULTATION":
      return "IN_CONSULTATION";
    case "CALLED":
      return "CALLED";
    case "WAITING_LAB":
      return "WAITING_LAB";
    case "PAUSED":
      return "PAUSED";
    case "WAITING":
      return "WAITING";
    case "CHECKED_IN":
      return "CHECKED_IN";
    case "WAITING_PAYMENT":
      return "WAITING_PAYMENT";
    case "COMPLETED":
      return "COMPLETED";
    case "NO_SHOW":
      return "NO_SHOW";
    case "INCOMPLETE":
      return "INCOMPLETE";
    case "SKIPPED":
      return "SKIPPED";
    case "CANCELLED":
      return "CANCELLED";
    case "SCHEDULED":
      if (appointment.status === "PENDING_RESOLUTION") {
        return "PENDING_RESOLUTION";
      }
      if (now.getTime() > startsAtDate.getTime() + CHECK_IN_GRACE_MS) {
        return "NO_SHOW";
      }
      return "CONFIRMED";
    default:
      break;
  }

  if (appointment.careSessions.some(({ status }) => status === "COMPLETED")) {
    return "COMPLETED";
  }
  if (appointment.careSessions.some(({ status }) => status === "NO_SHOW")) {
    return "NO_SHOW";
  }
  if (appointment.careSessions.some(({ status }) => status === "INCOMPLETE")) {
    return "INCOMPLETE";
  }
  if (appointment.status === "PENDING_RESOLUTION") {
    return "PENDING_RESOLUTION";
  }
  return "CONFIRMED";
}

function resolveInvoiceSummary(
  invoice: PatientAppointmentResponse["invoices"][number] | undefined,
  sessionStatus: string | undefined,
): { isPaid: boolean; feeNote: string } {
  if (!invoice) {
    return {
      isPaid: false,
      feeNote:
        sessionStatus === "WAITING_PAYMENT"
          ? "Chờ lễ tân lập hóa đơn tại quầy"
          : "Chưa có thông tin hóa đơn",
    };
  }

  if (invoice.status === "VOID") {
    return { isPaid: false, feeNote: "Hóa đơn đã hủy" };
  }

  if (invoice.paymentStatus) {
    const outstanding = Number(invoice.outstandingAmount ?? 0);
    const formattedOutstanding = Number.isFinite(outstanding)
      ? new Intl.NumberFormat("vi-VN").format(outstanding)
      : null;

    switch (invoice.paymentStatus) {
      case "PAID":
        return { isPaid: true, feeNote: "Đã thanh toán" };
      case "OVERPAID":
        return { isPaid: true, feeNote: "Đã thanh toán (dư, chờ hoàn)" };
      case "PARTIALLY_PAID":
        return {
          isPaid: false,
          feeNote: invoice.hasPendingReconciliation
            ? "Đang đối soát thanh toán"
            : formattedOutstanding && outstanding > 0
              ? `Đã thanh toán một phần (còn ${formattedOutstanding} đ)`
              : "Đã thanh toán một phần",
        };
      case "PARTIALLY_REFUNDED":
        return { isPaid: false, feeNote: "Đã hoàn tiền một phần" };
      case "REFUNDED":
        return { isPaid: false, feeNote: "Đã hoàn tiền" };
      case "UNPAID":
        return {
          isPaid: false,
          feeNote: invoice.hasPendingReconciliation
            ? "Đang đối soát thanh toán"
            : "Chưa thanh toán (thanh toán tại quầy)",
        };
    }
  }

  const totalAmount = Number(invoice.totalAmount);
  const receivedAmount =
    invoice.receivedAmount !== undefined
      ? Number(invoice.receivedAmount)
      : invoice.transactions.reduce(
          (total, transaction) => total + Number(transaction.amount),
          0,
        );
  const refundedAmount = Number(invoice.refundedAmount ?? 0);
  const netPaid = receivedAmount - refundedAmount;
  const isPaid = totalAmount > 0 && netPaid >= totalAmount;

  return {
    isPaid,
    feeNote: isPaid ? "Đã thanh toán" : "Hóa đơn đang mở",
  };
}

const SESSION_STATUS_PRIORITY: Record<string, number> = {
  IN_CONSULTATION: 1,
  CALLED: 2,
  WAITING_LAB: 3,
  PAUSED: 4,
  WAITING: 5,
  CHECKED_IN: 6,
  WAITING_PAYMENT: 7,
  SCHEDULED: 8,
  SKIPPED: 9,
  COMPLETED: 10,
  INCOMPLETE: 11,
  NO_SHOW: 12,
  CANCELLED: 13,
};

function selectPrimaryCareSession(
  careSessions: PatientAppointmentResponse["careSessions"],
) {
  if (careSessions.length <= 1) return careSessions[0];
  return [...careSessions].sort((first, second) => {
    const firstRank = SESSION_STATUS_PRIORITY[first.status] ?? 99;
    const secondRank = SESSION_STATUS_PRIORITY[second.status] ?? 99;
    if (firstRank !== secondRank) return firstRank - secondRank;
    return (
      new Date(second.appointmentSlot.startsAt).getTime() -
      new Date(first.appointmentSlot.startsAt).getTime()
    );
  })[0];
}

function mapPatientAppointment(
  appointment: PatientAppointmentResponse,
  now: Date,
): Appointment {
  const session = selectPrimaryCareSession(appointment.careSessions);
  const slot = session?.appointmentSlot;
  const doctor = slot?.doctorSchedule.doctor;
  const startsAt = slot?.startsAt;
  const startsAtDate = startsAt ? new Date(startsAt) : now;
  const kind = resolveAppointmentKind(appointment, session, startsAtDate, now);
  const isLateCheckInWindow =
    kind === "CONFIRMED" &&
    session?.status === "SCHEDULED" &&
    now.getTime() > startsAtDate.getTime() &&
    now.getTime() <= startsAtDate.getTime() + CHECK_IN_GRACE_MS;
  const consultation =
    session?.consultation ??
    appointment.careSessions.find((item) => item.consultation)?.consultation;
  const consultationInvoice = session?.consultation?.id
    ? appointment.invoices.find(
        (item) => item.consultationId === session.consultation?.id,
      )
    : undefined;
  const singleSessionInvoice =
    appointment.careSessions.length === 1
      ? appointment.invoices.find((item) => item.status === "OPEN") ??
        appointment.invoices.find((item) => item.status !== "VOID")
      : undefined;
  const invoice = consultationInvoice ?? singleSessionInvoice;
  const amount = invoice ? Number(invoice.totalAmount) : Number.NaN;
  const { isPaid, feeNote } = resolveInvoiceSummary(invoice, session?.status);
  const invoiceId =
    invoice?.status === "OPEN" &&
    (invoice.paymentStatus === "PAID" ||
      invoice.paymentStatus === "OVERPAID" ||
      invoice.paymentStatus === "PARTIALLY_REFUNDED")
      ? invoice.id
      : undefined;

  const careSessionsSummary =
    appointment.careSessions.length > 1
      ? appointment.careSessions.map((item) => {
          const itemDoctor = item.appointmentSlot.doctorSchedule.doctor;
          const itemStart = new Date(item.appointmentSlot.startsAt);
          return {
            specialtyName:
              item.specialty.name || itemDoctor.specialty.name || "Chưa cập nhật",
            doctorName: itemDoctor.user.fullName || "Chưa phân công bác sĩ",
            room: itemDoctor.specialty.roomCode
              ? `Phòng ${itemDoctor.specialty.roomCode}`
              : "Chưa cập nhật",
            kind: resolveAppointmentKind(appointment, item, itemStart, now),
            queue: item.queueNumber ? `STT #${item.queueNumber}` : undefined,
            consultationId: item.consultation?.id,
          };
        })
      : undefined;

  return {
    id: appointment.id,
    appointmentSlotId: slot?.id,
    doctorId: doctor?.id,
    startsAt,
    code: appointment.appointmentCode,
    kind,
    daysFromNow: getClinicDaysFromNow(startsAtDate, now),
    time: formatClinicTime(startsAtDate),
    bookedAt: new Intl.DateTimeFormat("vi-VN", {
      timeZone: CLINIC_TIME_ZONE,
    }).format(new Date(appointment.createdAt)),
    doctor: {
      name: doctor?.user.fullName ?? "Chưa phân công bác sĩ",
      title: doctor?.qualification ?? "Bác sĩ",
      initials: doctor ? getInitials(doctor.user.fullName) : "",
      specialty:
        session?.specialty.name ?? doctor?.specialty.name ?? "Chưa cập nhật",
    },
    room: doctor?.specialty.roomCode
      ? `Phòng ${doctor.specialty.roomCode}`
      : "Chưa cập nhật",
    feeLabel: "Chi phí khám:",
    fee:
      Number.isFinite(amount) && amount >= 0
        ? new Intl.NumberFormat("vi-VN").format(amount)
        : "Chưa có",
    feeNote,
    queue: session?.queueNumber ? `STT #${session.queueNumber}` : undefined,
    phone: formatPhone(appointment.patient.phone),
    rescheduleCount: appointment.rescheduleCount,
    consultationId: consultation?.id,
    hasReview: !!consultation?.review,
    isPaid,
    invoiceId,
    isLateCheckInWindow,
    careSessionsSummary,
  };
}

export async function getMyAppointments(): Promise<Appointment[]> {
  const appointments =
    await request<PatientAppointmentResponse[]>("/me/appointments");
  const now = new Date();
  return appointments.map((appointment) =>
    mapPatientAppointment(appointment, now),
  );
}

export function getMyScheduleProposals() {
  return request<ScheduleProposal[]>("/me/schedule-proposals");
}

export function respondToScheduleProposal(
  proposalId: string,
  decision: "ACCEPT" | "REJECT",
) {
  return request(
    `/me/schedule-proposals/${encodeURIComponent(proposalId)}/respond`,
    {
      method: "POST",
      body: JSON.stringify({ decision }),
    },
  );
}

export function cancelAppointment(appointmentId: string) {
  return request(`/me/appointments/${appointmentId}/cancel`, {
    method: "POST",
    body: JSON.stringify({ reason: "Bệnh nhân yêu cầu hủy lịch" }),
  });
}

export function rescheduleAppointment(
  appointmentId: string,
  newAppointmentSlotId: string,
) {
  return request(`/me/appointments/${appointmentId}/reschedule`, {
    method: "POST",
    body: JSON.stringify({ newAppointmentSlotId }),
  });
}
