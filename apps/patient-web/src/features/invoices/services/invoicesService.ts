import { authenticatedFetch } from "@/features/auth/services/authenticatedFetch";

export type InvoicePaymentStatus = "PAID" | "OVERPAID" | "PARTIALLY_REFUNDED";

export type InvoiceChargeDetail = {
  code: string;
  specialtyName?: string;
  quantity: number;
  unitPrice: string;
  amount: string;
};

export type PatientInvoice = {
  id: string;
  invoiceCode: string;
  consultationId: string | null;
  appointmentId: string;
  appointmentCode: string;
  appointmentAt: string | null;
  doctorName: string | null;
  specialtyName: string | null;
  currency: string;
  chargeDetails: InvoiceChargeDetail[];
  totalAmount: string;
  receivedAmount: string;
  refundedAmount: string;
  netPaidAmount: string;
  paymentStatus: InvoicePaymentStatus;
  createdAt: string;
};

export type InvoiceTransaction = {
  id: string;
  provider: string;
  transactionType: "PAYMENT" | "REFUND";
  amount: string;
  occurredAt: string;
};

export type PatientInvoiceDetail = PatientInvoice & {
  transactions: InvoiceTransaction[];
};

export type PatientInvoiceList = {
  items: PatientInvoice[];
  summary: {
    invoiceCount: number;
    totalPaid: string;
  };
  pagination: {
    totalItems: number;
    itemsPerPage: number;
    currentPage: number;
    totalPages: number;
  };
};

type ApiResponse<T> = {
  success: boolean;
  data: T;
  pagination?: PatientInvoiceList["pagination"];
  message?: string | string[];
};

const API_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ||
  "http://localhost:4000/api/v1";

export class InvoicesApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

async function request<T>(
  path: string,
  signal?: AbortSignal,
): Promise<ApiResponse<T>> {
  let response: Response;
  try {
    response = await authenticatedFetch(path, { signal });
  } catch (error: unknown) {
    if (error instanceof TypeError) {
      throw new InvoicesApiError(
        `Không thể kết nối API tại ${API_URL}. Hãy thử lại sau.`,
      );
    }
    throw error;
  }

  let payload: ApiResponse<T> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<T>;
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const message = payload?.message
      ? Array.isArray(payload.message)
        ? payload.message.join(", ")
        : payload.message
      : "Không thể tải hóa đơn. Vui lòng thử lại.";
    throw new InvoicesApiError(message, response.status);
  }
  if (!payload) throw new InvoicesApiError("Phản hồi từ máy chủ không hợp lệ.");
  if (!payload.success || payload.data === undefined || payload.data === null) {
    const message = payload.message
      ? Array.isArray(payload.message)
        ? payload.message.join(", ")
        : payload.message
      : "Máy chủ không trả về dữ liệu hóa đơn hợp lệ.";
    throw new InvoicesApiError(message, response.status);
  }
  return payload;
}

export async function getPatientInvoices(
  options: {
    page: number;
    limit: number;
    year?: number;
    search?: string;
  },
  signal?: AbortSignal,
): Promise<PatientInvoiceList> {
  const query = new URLSearchParams({
    page: String(options.page),
    limit: String(options.limit),
  });
  if (options.year) query.set("year", String(options.year));
  if (options.search) query.set("search", options.search);

  const response = await request<{
    items: PatientInvoice[];
    summary: PatientInvoiceList["summary"];
  }>(`/me/invoices?${query}`, signal);
  if (!response.pagination) {
    throw new InvoicesApiError(
      "Phản hồi danh sách hóa đơn thiếu thông tin phân trang.",
    );
  }
  return {
    ...response.data,
    pagination: response.pagination,
  };
}

export async function getPatientInvoice(
  invoiceId: string,
  signal?: AbortSignal,
): Promise<PatientInvoiceDetail> {
  const response = await request<PatientInvoiceDetail>(
    `/me/invoices/${encodeURIComponent(invoiceId)}`,
    signal,
  );
  return response.data;
}
