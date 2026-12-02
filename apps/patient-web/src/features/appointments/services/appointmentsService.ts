import type { Appointment } from "../data";
import { authenticatedFetch } from "@/features/auth/services/authenticatedFetch";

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
    totalAmount: string;
    status: "OPEN" | "VOID";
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
  const payload = (await response.json()) as ApiResponse<T> & {
    message?: string | string[];
  };
  if (!response.ok) {
    const message = Array.isArray(payload.message)
      ? payload.message.join(", ")
      : payload.message || "Không thể kết nối đến hệ thống";
    throw new ApiRequestError(message, response.status);
  }
  return payload.data;
}

export async function getAppointmentAvailability(
  date: string,
  doctorId?: string,
  specialtyId?: string,
  signal?: AbortSignal,
) {
  const query = new URLSearchParams({ date });
  if (doctorId) query.set("doctorId", doctorId);
  if (specialtyId) query.set("specialtyId", specialtyId);

  const availability: AppointmentAvailabilityResponse["items"] = [];
  let total = 0;

  {
    const response = await request<AppointmentAvailabilityResponse>(
      `/appointments/availability?${query}`,
      { signal },
    );
    if (!Number.isInteger(response.total) || response.total < 0) {
      throw new Error("API trả về tổng số khung giờ không hợp lệ.");
    }

    availability.push(...response.items);
    total = response.total;
    if (response.items.length === 0 && availability.length < total) {
      throw new Error("API không trả đủ các trang khung giờ khám.");
    }
  }

  return availability.map(({ doctor, ...slot }) => ({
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

function getDaysFromNow(date: Date, now: Date): number {
  const appointmentDay = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  );
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((appointmentDay.getTime() - today.getTime()) / 86_400_000);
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

function mapPatientAppointment(
  appointment: PatientAppointmentResponse,
  now: Date,
): Appointment {
  const session = appointment.careSessions[0];
  const slot = session?.appointmentSlot;
  const doctor = slot?.doctorSchedule.doctor;
  const startsAt = slot?.startsAt;
  const startsAtDate = startsAt ? new Date(startsAt) : now;
  const isCompleted = appointment.careSessions.some(
    ({ status }) => status === "COMPLETED",
  );
  const isNoShow = appointment.careSessions.some(
    ({ status }) => status === "NO_SHOW",
  );
  const isIncomplete = appointment.careSessions.some(
    ({ status }) => status === "INCOMPLETE",
  );
  const isSkipped =
    session?.status === "SKIPPED" ||
    (startsAtDate.getTime() < now.getTime() && session?.status === "SCHEDULED");
  const kind =
    appointment.status === "CANCELLED"
      ? "cancelled"
      : session?.status === "WAITING_PAYMENT"
        ? "waiting-payment"
        : isCompleted
          ? "completed"
          : isNoShow
            ? "no-show"
            : isIncomplete
              ? "incomplete"
              : isSkipped
                ? "skipped"
                : appointment.status === "PENDING_RESOLUTION"
                ? "pending"
                : "confirmed";
  const invoice =
    appointment.invoices.find((item) => item.status === "OPEN") ??
    appointment.invoices.find((item) => item.status !== "VOID");
  const amount = invoice ? Number(invoice.totalAmount) : Number.NaN;
  const isPaid =
    !!invoice &&
    Number(invoice.totalAmount) > 0 &&
    invoice.transactions.reduce(
      (total, transaction) => total + Number(transaction.amount),
      0,
    ) >= Number(invoice.totalAmount);
  const consultation = session?.consultation;

  return {
    id: appointment.id,
    appointmentSlotId: slot?.id,
    doctorId: doctor?.id,
    startsAt,
    code: appointment.appointmentCode,
    kind,
    daysFromNow: getDaysFromNow(startsAtDate, now),
    time: `${String(startsAtDate.getHours()).padStart(2, "0")}:${String(startsAtDate.getMinutes()).padStart(2, "0")}`,
    bookedAt: new Intl.DateTimeFormat("vi-VN").format(
      new Date(appointment.createdAt),
    ),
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
    feeNote: invoice
      ? isPaid
        ? "Đã thanh toán"
        : invoice.status === "OPEN"
          ? "Hóa đơn đang mở"
          : "Hóa đơn đã hủy"
      : "Chưa có thông tin hóa đơn",
    queue: session?.queueNumber ? `STT #${session.queueNumber}` : undefined,
    phone: formatPhone(appointment.patient.phone),
    rescheduleCount: appointment.rescheduleCount,
    consultationId: consultation?.id,
    hasReview: !!consultation?.review,
    isPaid,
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
