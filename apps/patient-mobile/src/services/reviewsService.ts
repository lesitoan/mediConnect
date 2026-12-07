import { apiRequest } from './apiClient';
import { getInvoiceOverview } from './invoiceService';

export type ReviewCriteriaRatings = {
  doctor: number;
  waiting: number;
  facility: number;
  guidance: number;
};

export type ReviewInput = {
  doctorRating: number;
  serviceRating: number;
  criteriaRatings: ReviewCriteriaRatings;
  comment?: string;
};

export type ReviewRecord = ReviewInput & {
  id: string;
  editCount: number;
  canEdit: boolean;
};

export type ReviewVisitContext = {
  consultationId: string;
  appointmentCode: string;
  date: string;
  time: string;
  doctorName: string;
  specialtyName: string;
  room: string;
};

export type ReviewVisit = ReviewVisitContext & {
  careSessionStatus: string;
  canReview: boolean;
  review: ReviewRecord | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function extractRows(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (isRecord(value) && Array.isArray(value.data)) return value.data;
  throw new Error('API trả về danh sách lượt khám đánh giá không hợp lệ.');
}

function readRating(value: unknown, field: string): number {
  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < 1 ||
    value > 5
  ) {
    throw new Error(`API trả về điểm ${field} không hợp lệ.`);
  }
  return value;
}

function mapReview(value: unknown): ReviewRecord {
  if (!isRecord(value) || !isRecord(value.criteriaRatings)) {
    throw new Error('API trả về nội dung đánh giá không hợp lệ.');
  }
  if (
    typeof value.id !== 'string' ||
    typeof value.editCount !== 'number' ||
    !Number.isInteger(value.editCount)
  ) {
    throw new Error('API thiếu thông tin bắt buộc của đánh giá.');
  }

  const criteriaRatings: ReviewCriteriaRatings = {
    doctor: readRating(value.criteriaRatings.doctor, 'bác sĩ'),
    waiting: readRating(value.criteriaRatings.waiting, 'tiếp đón'),
    facility: readRating(value.criteriaRatings.facility, 'cơ sở vật chất'),
    guidance: readRating(value.criteriaRatings.guidance, 'hướng dẫn'),
  };

  return {
    id: value.id,
    doctorRating: readRating(value.doctorRating, 'bác sĩ'),
    serviceRating: readRating(value.serviceRating, 'dịch vụ'),
    criteriaRatings,
    comment: typeof value.comment === 'string' ? value.comment : undefined,
    editCount: value.editCount,
    canEdit:
      typeof value.canEdit === 'boolean'
        ? value.canEdit
        : value.editCount < 1,
  };
}

function formatClinicDate(value: string): { date: string; time: string } {
  const parsedDate = new Date(value);
  if (Number.isNaN(parsedDate.getTime())) {
    throw new Error('API trả về ngày khám không hợp lệ.');
  }

  const date = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(parsedDate);
  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(parsedDate);
  return { date, time };
}

function mapEligibleVisit(value: unknown): ReviewVisit {
  if (!isRecord(value) || !isRecord(value.consultation)) {
    throw new Error('API trả về lượt khám đánh giá không hợp lệ.');
  }
  const consultation = value.consultation;
  const careSession = consultation.careSession;
  if (!isRecord(careSession)) {
    throw new Error('API thiếu thông tin phiên khám.');
  }
  const appointment = careSession.appointment;
  const specialty = careSession.specialty;
  const slot = careSession.appointmentSlot;
  if (
    !isRecord(appointment) ||
    !isRecord(specialty) ||
    !isRecord(slot) ||
    !isRecord(slot.doctorSchedule) ||
    !isRecord(slot.doctorSchedule.doctor) ||
    !isRecord(slot.doctorSchedule.doctor.user) ||
    typeof consultation.id !== 'string' ||
    typeof careSession.status !== 'string' ||
    typeof appointment.appointmentCode !== 'string' ||
    typeof specialty.name !== 'string' ||
    typeof slot.startsAt !== 'string' ||
    typeof slot.doctorSchedule.doctor.user.fullName !== 'string'
  ) {
    throw new Error('API thiếu thông tin bác sĩ hoặc lịch khám.');
  }

  const doctor = slot.doctorSchedule.doctor;
  const clinicDate = formatClinicDate(slot.startsAt);
  const review =
    consultation.review === null || consultation.review === undefined
      ? null
      : mapReview(consultation.review);

  return {
    consultationId: consultation.id,
    careSessionStatus: careSession.status,
    appointmentCode: appointment.appointmentCode,
    date: clinicDate.date,
    time: clinicDate.time,
    doctorName: doctor.user.fullName,
    specialtyName: specialty.name,
    room:
      typeof specialty.roomCode === 'string'
        ? `Phòng ${specialty.roomCode}`
        : 'Chưa cập nhật',
    canReview: value.canReview === true,
    review,
  };
}

export async function getReviewVisits(): Promise<ReviewVisit[]> {
  const [response, invoiceOverview] = await Promise.all([
    apiRequest<unknown>('/me/reviews/eligible-visits'),
    getInvoiceOverview(),
  ]);
  const paidAppointmentCodes = new Set(
    invoiceOverview.invoices
      .filter(
        (invoice) =>
          invoice.status === 'OPEN' && invoice.paymentStatus === 'PAID',
      )
      .map((invoice) => invoice.appointmentCode),
  );

  return extractRows(response)
    .map(mapEligibleVisit)
    .filter(
      (visit) =>
        visit.careSessionStatus === 'COMPLETED' &&
        paidAppointmentCodes.has(visit.appointmentCode) &&
        (visit.canReview || visit.review !== null),
    );
}

export async function getReviewDetail(
  consultationId: string,
): Promise<ReviewRecord | null> {
  const response = await apiRequest<unknown>(
    `/me/consultations/${encodeURIComponent(consultationId)}/review`,
  );
  return response === null ? null : mapReview(response);
}

export async function createReview(
  consultationId: string,
  input: ReviewInput,
): Promise<ReviewRecord> {
  const response = await apiRequest<unknown>(
    `/me/consultations/${encodeURIComponent(consultationId)}/review`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
  return mapReview(response);
}

export async function updateReview(
  consultationId: string,
  input: ReviewInput,
): Promise<ReviewRecord> {
  const response = await apiRequest<unknown>(
    `/me/consultations/${encodeURIComponent(consultationId)}/review`,
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    },
  );
  return mapReview(response);
}
