import { authenticatedFetch } from "@/features/auth/services/authenticatedFetch";

export type ConsultationPrescriptionItem = {
  id?: string;
  name: string;
  strength?: string;
  dose?: string;
  route?: string;
  frequency?: string;
  days?: number;
  quantity?: number;
  instructions?: string;
};

export type ParsedPrescription = {
  items: ConsultationPrescriptionItem[];
  fallbackText: string | null;
};

export type ConsultationSummary = {
  id: string;
  careSessionId: string;
  startedAt: string | null;
  completedAt: string | null;
  followUpDate: string | null;
  appointmentId: string;
  appointmentCode: string;
  careSessionStatus: string;
  doctor: { id: string; fullName: string };
  specialty: { id: string; name: string };
  primaryDiagnosis: {
    diagnosisName: string;
    diagnosisCode: string | null;
  } | null;
};

export type ConsultationDiagnosticFile = {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  uploadedAt: string;
  orderRef: string;
};

export type ConsultationMedicalRecord = {
  id: string;
  careSessionId: string;
  clinicalNotes: string | null;
  prescription: ConsultationPrescriptionItem[] | string | null;
  labOrderNotes: string | null;
  labResultNotes: string | null;
  patientAdvice?: string | null;
  followUpReason?: string | null;
  diagnosticFiles?: ConsultationDiagnosticFile[];
  labResults?: ConsultationLabResult[];
  followUpDate: string | null;
  startedAt: string | null;
  completedAt: string | null;
  lockedAt: string | null;
  appointment: { id: string; appointmentCode: string; status: string };
  patient: {
    id: string;
    patientCode: string;
    fullName: string;
    dateOfBirth: string | null;
    gender: string | null;
  };
  doctor: { id: string; fullName: string };
  specialty: { id: string; name: string };
  slot: { startsAt: string; endsAt: string };
  room: string;
  careSessionStatus: string;
  diagnoses: Array<{
    id: string;
    diagnosisName: string;
    diagnosisCode: string | null;
    isPrimary: boolean;
    notes: string | null;
  }>;
};

export type ConsultationLabResult = {
  service: string;
  result: string;
  returnedAt: string | null;
  images: { id: string; name: string; mimeType: string }[];
};

export async function getConsultationDiagnosticImage(
  consultationId: string,
  fileId: string,
  signal?: AbortSignal,
): Promise<Blob> {
  const response = await authenticatedFetch(
    `/me/consultations/${encodeURIComponent(consultationId)}/diagnostic-images/${encodeURIComponent(fileId)}`,
    { signal },
  );
  if (!response.ok)
    throw new MedicalRecordsApiError(
      "Không thể tải ảnh kết quả. Vui lòng thử lại.",
      response.status,
    );
  const blob = await response.blob();
  if (!["image/png", "image/jpeg", "image/webp"].includes(blob.type)) {
    throw new Error("Tệp kết quả không phải ảnh được hỗ trợ.");
  }
  return blob;
}

type ApiPagination = {
  totalItems: number;
  totalPages: number;
  currentPage: number;
};

type ApiResponse<T> = {
  success: boolean;
  data: T;
  pagination?: ApiPagination;
  message?: string | string[];
};

const API_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ||
  "http://localhost:4000/api/v1";
const CONSULTATION_PAGE_SIZE = 50;

export async function fetchConsultationDiagnosticFileBlobUrl(
  consultationId: string,
  fileId: string,
): Promise<string> {
  const response = await authenticatedFetch(
    `/me/consultations/${encodeURIComponent(consultationId)}/files/${encodeURIComponent(fileId)}`,
    { credentials: "include" },
  );
  if (!response.ok) {
    throw new MedicalRecordsApiError(
      "Không thể tải tệp kết quả cận lâm sàng.",
      response.status,
    );
  }
  const blob = await response.blob();
  return URL.createObjectURL(blob);
}

export class MedicalRecordsApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

function normalizePrescriptionItem(
  entry: unknown,
): ConsultationPrescriptionItem | null {
  if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
    return null;
  }
  const item = entry as Record<string, unknown>;
  const name = typeof item.name === "string" ? item.name.trim() : "";
  if (!name) return null;

  return {
    id: typeof item.id === "string" ? item.id : undefined,
    name,
    strength: typeof item.strength === "string" ? item.strength.trim() : "",
    dose: typeof item.dose === "string" ? item.dose.trim() : "",
    route: typeof item.route === "string" ? item.route.trim() : "",
    frequency: typeof item.frequency === "string" ? item.frequency.trim() : "",
    days:
      typeof item.days === "number" && Number.isFinite(item.days)
        ? item.days
        : undefined,
    quantity:
      typeof item.quantity === "number" && Number.isFinite(item.quantity)
        ? item.quantity
        : undefined,
    instructions:
      typeof item.instructions === "string" ? item.instructions.trim() : "",
  };
}

export function parseConsultationPrescription(
  value: ConsultationMedicalRecord["prescription"],
): ParsedPrescription {
  if (!value) return { items: [], fallbackText: null };

  if (Array.isArray(value)) {
    const items = value
      .map(normalizePrescriptionItem)
      .filter((item): item is ConsultationPrescriptionItem => item !== null);
    return { items, fallbackText: null };
  }

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return { items: [], fallbackText: null };
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        const items = parsed
          .map(normalizePrescriptionItem)
          .filter(
            (item): item is ConsultationPrescriptionItem => item !== null,
          );
        if (items.length > 0) {
          return { items, fallbackText: null };
        }
      }
    } catch {
      return { items: [], fallbackText: trimmed };
    }
    return { items: [], fallbackText: trimmed };
  }

  return { items: [], fallbackText: null };
}

async function request<T>(
  path: string,
  signal?: AbortSignal,
): Promise<ApiResponse<T>> {
  let response: Response;
  try {
    response = await authenticatedFetch(path, {
      credentials: "include",
      signal,
    });
  } catch {
    throw new Error(
      `Không thể kết nối API tại ${API_URL}. Hãy khởi động backend và kiểm tra cấu hình.`,
    );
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
      : "Không thể tải hồ sơ bệnh án.";
    throw new MedicalRecordsApiError(message, response.status);
  }
  if (!payload || !payload.success) {
    throw new Error("API không xác nhận yêu cầu tải hồ sơ bệnh án thành công.");
  }
  return payload;
}

export async function getMyConsultations(
  filters?: { startDate?: string; endDate?: string },
  signal?: AbortSignal,
): Promise<ConsultationSummary[]> {
  const results: ConsultationSummary[] = [];
  let page = 1;
  let totalPages = 1;

  do {
    const query = new URLSearchParams({
      page: String(page),
      limit: String(CONSULTATION_PAGE_SIZE),
    });
    if (filters?.startDate && filters?.endDate) {
      query.set("startDate", filters.startDate);
      query.set("endDate", filters.endDate);
    }

    const response = await request<ConsultationSummary[]>(
      `/me/consultations?${query}`,
      signal,
    );
    if (!Array.isArray(response.data)) {
      throw new Error("API trả về danh sách phiên khám không hợp lệ.");
    }

    results.push(...response.data);
    totalPages = response.pagination?.totalPages ?? 1;
    if (response.data.length === 0 && page < totalPages) {
      break;
    }
    page += 1;
  } while (page <= totalPages);

  return results;
}

export async function getMyConsultation(
  consultationId: string,
  signal?: AbortSignal,
): Promise<ConsultationMedicalRecord> {
  const response = await request<ConsultationMedicalRecord>(
    `/me/consultations/${encodeURIComponent(consultationId)}`,
    signal,
  );
  return response.data;
}
