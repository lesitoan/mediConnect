import { authenticatedFetch } from "@/features/auth/services/authenticatedFetch";

type ApiResponse<T> = {
  success: boolean;
  data: T;
};

export type ReviewDetails = {
  id: string;
  consultationId: string;
  doctorRating: number;
  serviceRating: number;
  criteriaRatings: {
    doctor: number;
    waiting: number;
    facility: number;
    guidance: number;
  } | null;
  comment: string | null;
  createdAt: string;
  editCount: number;
  canEdit: boolean;
};

export type ReviewInput = {
  doctorRating: number;
  serviceRating: number;
  criteriaRatings: {
    doctor: number;
    waiting: number;
    facility: number;
    guidance: number;
  };
  comment?: string;
};

export type EligibleVisit = {
  consultation: {
    id: string;
    completedAt: string | null;
    review: { id: string } | null;
    careSession: {
      appointment: { appointmentCode: string };
      specialty: { name: string; roomCode: string };
      appointmentSlot: {
        startsAt: string;
        doctorSchedule: { doctor: { user: { fullName: string } } };
      };
    };
  };
  canReview: boolean;
};

export class ReviewApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function readReviewPayload<T>(
  response: Response,
  fallbackError: string,
): Promise<T> {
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
    const message = Array.isArray(payload?.message)
      ? payload.message.join(", ")
      : payload?.message || fallbackError;
    throw new ReviewApiError(message, response.status);
  }
  if (!payload) {
    throw new ReviewApiError("Phản hồi từ máy chủ không hợp lệ.", response.status);
  }
  return payload.data;
}

export async function createReview(
  consultationId: string,
  input: ReviewInput,
) {
  const response = await authenticatedFetch(
    `/me/consultations/${consultationId}/review`,
    {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
  );
  return readReviewPayload<unknown>(response, "Không thể gửi đánh giá.");
}

export async function getEligibleVisits() {
  const response = await authenticatedFetch("/me/reviews/eligible-visits");
  return readReviewPayload<EligibleVisit[]>(
    response,
    "Không thể tải danh sách phiên khám.",
  );
}

export async function getReview(consultationId: string) {
  const response = await authenticatedFetch(
    `/me/consultations/${consultationId}/review`,
  );
  return readReviewPayload<ReviewDetails | null>(
    response,
    "Không thể tải đánh giá.",
  );
}

export async function updateReview(
  consultationId: string,
  input: ReviewInput,
) {
  const response = await authenticatedFetch(
    `/me/consultations/${consultationId}/review`,
    {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
  );
  return readReviewPayload<ReviewDetails>(
    response,
    "Không thể cập nhật đánh giá.",
  );
}

