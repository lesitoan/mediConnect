import { authenticatedFetch } from "@/features/auth/services/authenticatedFetch";
import type { PatientAppointmentResponse } from "@/features/appointments/services/appointmentsService";

export type SepayQrData = {
  invoiceId: string;
  paymentCode: string;
  amount: string;
  bankCode: string;
  accountNumber: string;
  accountName: string;
  qrImageUrl: string;
};

type ApiResponse<T> = {
  success: boolean;
  data: T;
  message?: string | string[];
};

export async function getAppointmentByCode(code: string): Promise<PatientAppointmentResponse | null> {
  const response = await authenticatedFetch("/me/appointments");
  const payload = (await response.json()) as ApiResponse<PatientAppointmentResponse[]>;
  if (!response.ok) {
    const message = Array.isArray(payload.message)
      ? payload.message.join(", ")
      : payload.message || "Không thể tải thông tin hóa đơn.";
    throw new Error(message);
  }
  return payload.data.find((item) => item.appointmentCode === code) ?? null;
}

export async function getAppointmentById(id: string): Promise<PatientAppointmentResponse> {
  const response = await authenticatedFetch(`/me/appointments/${id}`);
  const payload = (await response.json()) as ApiResponse<PatientAppointmentResponse>;
  if (!response.ok) {
    const message = Array.isArray(payload.message)
      ? payload.message.join(", ")
      : payload.message || "Không thể tải thông tin hóa đơn.";
    throw new Error(message);
  }
  return payload.data;
}

export async function createSepayQr(invoiceId: string): Promise<SepayQrData> {
  const response = await authenticatedFetch(`/me/invoices/${invoiceId}/sepay-qr`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
  const payload = (await response.json()) as ApiResponse<SepayQrData>;
  if (!response.ok) {
    const message = Array.isArray(payload.message)
      ? payload.message.join(", ")
      : payload.message || "Không thể tạo mã thanh toán SePay.";
    throw new Error(message);
  }
  return payload.data;
}
