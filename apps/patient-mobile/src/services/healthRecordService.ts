import { apiRequest } from './apiClient';
import { getAccessToken } from './tokenStorage';

export type RecordCategoryId = 'VISIT_HISTORY' | 'LAB_RESULTS' | 'PRESCRIPTIONS';

export type RecordCategory = {
  id: RecordCategoryId;
  title: string;
  badgeLabel: string;
};

export type DiagnosticImage = {
  id: string;
  name: string;
  url: string;
  mimeType: string;
  headers?: Record<string, string>;
};

export type PrescriptionItem = {
  id: string;
  name: string;
  strength: string;
  dose: string;
  route: string;
  frequency: string;
  days: number;
  quantity: number;
  instructions: string;
};

export type LabResultCategory = 'LAB' | 'IMAGING';

export type LabResult = {
  id: string;
  orderRef: string;
  category: LabResultCategory;
  name: string;
  date: string;
  conclusion: string;
  status: 'WAITING' | 'IN_PROGRESS' | 'COMPLETED';
  images: DiagnosticImage[];
};

export type Visit = {
  id: string;
  careSessionId: string;
  appointmentCode: string;
  date: string;
  isoDate: string;
  department: string;
  doctorName: string;
  room: string;
  diagnosis: string;
  diagnoses: string[];
  prescription: PrescriptionItem[];
  labResults: LabResult[];
};

export type HealthRecordData = {
  visits: Visit[];
};

export type LatestVisit = Visit;

export type HealthRecordOverview = {
  latestVisit: LatestVisit | null;
  categories: RecordCategory[];
};

export type ConsultationDetail = {
  id: string;
  careSessionId: string;
  startedAt: string | null;
  completedAt: string | null;
  lockedAt: string | null;
  careSessionStatus: string;
  doctor: { id: string; fullName: string } | null;
  specialty: { id: string; name: string } | null;
  appointment: { id: string; appointmentCode: string; status: string };
  patient: {
    id: string;
    patientCode: string;
    fullName: string;
    dateOfBirth: string | null;
    gender: string | null;
  };
  clinicalNotes: string | null;
  labOrderNotes: string | null;
  labResultNotes: string | null;
  prescription: unknown;
  diagnoses: Array<{
    id: string;
    diagnosisName: string;
    diagnosisCode: string | null;
    isPrimary: boolean;
    notes: string | null;
  }>;
  slot: { startsAt: string; endsAt: string };
  room: string;
};

type PrimaryDiagnosis = {
  diagnosisName: string;
  diagnosisCode: string | null;
};

type ConsultationSummaryResponse = {
  id: string;
  careSessionId: string;
  startedAt: string | null;
  completedAt: string | null;
  appointmentCode: string;
  careSessionStatus: string;
  doctor: { id: string; fullName: string } | null;
  specialty: { id: string; name: string } | null;
  primaryDiagnosis: PrimaryDiagnosis | null;
};

const PAGE_LIMIT = 100;
const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '') ||
  'http://localhost:4000/api/v1';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function displayDate(value: string | null | undefined): string {
  if (!value) return 'Chưa cập nhật';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Chưa cập nhật';
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

function diagnosisText(diagnosis: PrimaryDiagnosis | null): string {
  if (!diagnosis) return 'Chưa ghi nhận chẩn đoán';
  const name = diagnosis.diagnosisName?.trim();
  const code = diagnosis.diagnosisCode?.trim();
  if (name && code) return `${name} (${code})`;
  return name || code || 'Chưa ghi nhận chẩn đoán';
}

function classifyLabService(service: string): LabResultCategory {
  const normalized = service.toLocaleLowerCase('vi');
  const imagingTerms = [
    'x-quang',
    'x quang',
    'xquang',
    'x-ray',
    'xray',
    'siêu âm',
    'ultrasound',
    'cộng hưởng từ',
    'chụp cắt lớp',
    'chụp cắt lớp vi tính',
    'chụp x',
    'mri',
    'computed tomography',
  ];
  const isCtStudy = /(^|[^a-z])ct(?=[\s-]|$)/.test(normalized);
  return imagingTerms.some((term) => normalized.includes(term)) || isCtStudy
    ? 'IMAGING'
    : 'LAB';
}

function parseLabData(source: string | null): Record<string, unknown> {
  if (!source) return {};
  try {
    const parsed: unknown = JSON.parse(source);
    if (isRecord(parsed)) return parsed;
    if (typeof parsed === 'string') {
      return {
        orders: parsed
          .split(';')
          .map((service) => service.trim())
          .filter(Boolean)
          .map((service) => ({ service })),
      };
    }
  } catch {
    return {
      orders: source
        .split(';')
        .map((service) => service.trim())
        .filter(Boolean)
        .map((service) => ({ service })),
    };
  }
  return {};
}

function readImages(
  files: unknown,
  consultationId: string,
  orderRef: string,
  headers?: Record<string, string>,
): DiagnosticImage[] {
  if (!Array.isArray(files)) return [];
  return files.flatMap((entry) => {
    if (
      !isRecord(entry) ||
      entry.orderRef !== orderRef ||
      typeof entry.id !== 'string' ||
      typeof entry.name !== 'string' ||
      typeof entry.mimeType !== 'string'
    ) {
      return [];
    }
    const query = new URLSearchParams({ orderRef });
    return [{
      id: entry.id,
      name: entry.name,
      mimeType: entry.mimeType,
      url: `${API_BASE_URL}/me/consultations/${encodeURIComponent(consultationId)}/lab-files/${encodeURIComponent(entry.id)}?${query.toString()}`,
      ...(headers ? { headers } : {}),
    }];
  });
}

export async function fetchDiagnosticImage(image: DiagnosticImage): Promise<string> {
  let response: Response;
  try {
    response = await fetch(image.url, {
      credentials: 'include',
      ...(image.headers ? { headers: image.headers } : {}),
    });
  } catch (error) {
    console.error('[health-record] CLS image request failed before response', {
      fileId: image.id,
      error,
    });
    throw error;
  }

  if (!response.ok) {
    console.error('[health-record] CLS image request failed', {
      fileId: image.id,
      status: response.status,
      statusText: response.statusText,
    });
    throw new Error(`Không tải được ảnh CLS (HTTP ${response.status}).`);
  }

  let blob: Blob;
  try {
    blob = await response.blob();
  } catch (error) {
    console.error('[health-record] CLS image body could not be read', {
      fileId: image.id,
      status: response.status,
      error,
    });
    throw error;
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        const error = new Error('Ảnh CLS không thể chuyển thành data URI.');
        console.error('[health-record] CLS image conversion failed', {
          fileId: image.id,
          error,
        });
        reject(error);
        return;
      }
      resolve(reader.result);
    };
    reader.onerror = () => {
      const error = reader.error ?? new Error('Không đọc được ảnh CLS.');
      console.error('[health-record] CLS image read failed', {
        fileId: image.id,
        error,
      });
      reject(error);
    };
    reader.onabort = () => {
      const error = new Error('Đã hủy tải ảnh CLS.');
      console.error('[health-record] CLS image read aborted', {
        fileId: image.id,
        error,
      });
      reject(error);
    };
    try {
      reader.readAsDataURL(blob);
    } catch (error) {
      console.error('[health-record] CLS image reader could not start', {
        fileId: image.id,
        error,
      });
      reject(error);
    }
  });
}

function parsePrescriptionItems(value: unknown): PrescriptionItem[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry, index) => {
    if (!isRecord(entry) || typeof entry.name !== 'string' || !entry.name.trim()) {
      return [];
    }
    return [{
      id: typeof entry.id === 'string' ? entry.id : `prescription-${index}`,
      name: entry.name.trim(),
      strength: typeof entry.strength === 'string' ? entry.strength : '',
      dose: typeof entry.dose === 'string' ? entry.dose : '',
      route: typeof entry.route === 'string' ? entry.route : '',
      frequency: typeof entry.frequency === 'string' ? entry.frequency : '',
      days: typeof entry.days === 'number' ? entry.days : 0,
      quantity: typeof entry.quantity === 'number' ? entry.quantity : 0,
      instructions:
        typeof entry.instructions === 'string' ? entry.instructions : '',
    }];
  });
}

function parseLabResults(
  detail: ConsultationDetail,
  headers?: Record<string, string>,
): LabResult[] {
  const labData = parseLabData(detail.labOrderNotes);
  const orders = Array.isArray(labData.orders)
    ? labData.orders.filter(isRecord)
    : typeof labData.orders === 'string'
      ? labData.orders
          .split(';')
          .map((service) => service.trim())
          .filter(Boolean)
          .map((service) => ({ service }))
      : [];
  const results = Array.isArray(labData.results)
    ? labData.results.filter(isRecord)
    : [];
  const resultFiles = Array.isArray(labData.resultFiles)
    ? labData.resultFiles.filter(isRecord)
    : [];

  const mapped = orders.flatMap((order, index) => {
    const record = order as Record<string, unknown>;
    const orderRef =
      typeof record.orderRef === 'string'
        ? record.orderRef.trim()
        : typeof record.service === 'string'
          ? record.service.trim()
          : '';
    if (!orderRef) return [];
    const result = results.find((entry) => entry.orderRef === orderRef);
    const resultText = typeof result?.result === 'string' ? result.result : '';
    const status: LabResult['status'] =
      result || resultText || record.status === 'COMPLETED'
        ? 'COMPLETED'
        : record.status === 'IN_PROGRESS'
          ? 'IN_PROGRESS'
          : 'WAITING';
    const orderCount = orders.length;
    const generalConclusion =
      orderCount === 1 && typeof detail.labResultNotes === 'string'
        ? detail.labResultNotes.trim()
        : '';
    const returnedAt =
      typeof result?.returnedAt === 'string'
        ? result.returnedAt
        : typeof record.completedAt === 'string'
          ? record.completedAt
          : detail.completedAt ?? detail.startedAt;

    return [{
      id: `${detail.id}-${index}`,
      orderRef,
      category: classifyLabService(
        typeof record.service === 'string' ? record.service : orderRef,
      ),
      name:
        typeof record.service === 'string' && record.service.trim()
          ? record.service.trim()
          : orderRef,
      date: displayDate(returnedAt),
      conclusion: resultText || generalConclusion,
      status,
      images: readImages(resultFiles, detail.id, orderRef, headers),
    }];
  });

  if (mapped.length === 0 && detail.labResultNotes?.trim()) {
    return [{
      id: `${detail.id}-result`,
      orderRef: '',
      category: 'LAB',
      name: 'Kết quả cận lâm sàng',
      date: displayDate(detail.completedAt ?? detail.startedAt),
      conclusion: detail.labResultNotes.trim(),
      status: 'COMPLETED',
      images: [],
    }];
  }
  return mapped;
}

function visitFromDetail(
  summary: ConsultationSummaryResponse,
  detail: ConsultationDetail,
  headers?: Record<string, string>,
): Visit {
  const diagnoses = Array.isArray(detail.diagnoses) ? detail.diagnoses : [];
  const primaryDiagnosis =
    diagnoses.find((diagnosis) => diagnosis.isPrimary) ??
    diagnoses[0] ??
    null;
  const isoDate = detail.slot.startsAt;
  return {
    id: detail.id,
    careSessionId: detail.careSessionId,
    appointmentCode: detail.appointment.appointmentCode,
    date: displayDate(isoDate),
    isoDate,
    department: detail.specialty?.name ?? summary.specialty?.name ?? 'Chưa cập nhật',
    doctorName: detail.doctor?.fullName ?? summary.doctor?.fullName ?? 'Chưa cập nhật',
    room: detail.room ? `Phòng ${detail.room}` : 'Chưa cập nhật',
    diagnosis: primaryDiagnosis
      ? diagnosisText(primaryDiagnosis)
      : diagnosisText(summary.primaryDiagnosis),
    diagnoses: diagnoses.length > 0
      ? diagnoses.map((diagnosis) => diagnosisText(diagnosis))
      : summary.primaryDiagnosis
        ? [diagnosisText(summary.primaryDiagnosis)]
        : [],
    prescription: parsePrescriptionItems(detail.prescription),
    labResults: parseLabResults(detail, headers),
  };
}

async function getConsultationSummaries(): Promise<ConsultationSummaryResponse[]> {
  const summaries: ConsultationSummaryResponse[] = [];
  let page = 1;
  let hasMore = true;

  while (hasMore) {
    const query = new URLSearchParams({
      page: String(page),
      limit: String(PAGE_LIMIT),
    });
    const response = await apiRequest<ConsultationSummaryResponse[]>(
      `/me/consultations?${query.toString()}`,
    );
    if (!Array.isArray(response)) {
      throw new Error('API trả về danh sách hồ sơ khám không hợp lệ.');
    }
    summaries.push(...response);
    hasMore = response.length === PAGE_LIMIT;
    page += 1;
  }

  return summaries;
}

export function getConsultationDetail(id: string): Promise<ConsultationDetail> {
  return apiRequest<ConsultationDetail>(
    `/me/consultations/${encodeURIComponent(id)}`,
  );
}

export async function getVisits(): Promise<Visit[]> {
  const summaries = await getConsultationSummaries();
  const details: ConsultationDetail[] = [];
  for (let offset = 0; offset < summaries.length; offset += 8) {
    const batch = summaries.slice(offset, offset + 8);
    details.push(
      ...(await Promise.all(
        batch.map((summary) => getConsultationDetail(summary.id)),
      )),
    );
  }
  const accessToken = await getAccessToken();
  const headers = accessToken
    ? { Authorization: `Bearer ${accessToken}` }
    : undefined;
  const summaryById = new Map(summaries.map((summary) => [summary.id, summary]));

  return details
    .map((detail) => {
      const summary = summaryById.get(detail.id);
      return summary ? visitFromDetail(summary, detail, headers) : null;
    })
    .filter((visit): visit is Visit => visit !== null);
}

export async function getHealthRecordData(): Promise<HealthRecordData> {
  return { visits: await getVisits() };
}

export async function getHealthRecordOverview(): Promise<HealthRecordOverview> {
  const { visits } = await getHealthRecordData();
  const categories: RecordCategory[] = [];
  const labCount = visits.reduce((count, visit) => count + visit.labResults.length, 0);
  const prescriptionCount = visits.reduce(
    (count, visit) => count + visit.prescription.length,
    0,
  );

  if (visits.length > 0) {
    categories.push({
      id: 'VISIT_HISTORY',
      title: 'Lịch sử khám & Chẩn đoán',
      badgeLabel: `${visits.length} lượt khám`,
    });
  }
  if (labCount > 0) {
    categories.push({
      id: 'LAB_RESULTS',
      title: 'Kết quả cận lâm sàng',
      badgeLabel: `${labCount} kết quả`,
    });
  }
  if (prescriptionCount > 0) {
    categories.push({
      id: 'PRESCRIPTIONS',
      title: 'Đơn thuốc & Lịch uống',
      badgeLabel: `${prescriptionCount} thuốc`,
    });
  }

  return {
    latestVisit: visits[0] ?? null,
    categories,
  };
}