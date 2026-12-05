import { authenticatedFetch } from "@/features/auth/services/authenticatedFetch";

export type PatientNotification = {
  id: string;
  userId: string;
  notificationType: string;
  title: string;
  content: string;
  referenceType: string | null;
  referenceId: string | null;
  readAt: string | null;
  createdAt: string;
};

export type PatientNotificationList = {
  items: PatientNotification[];
  unreadCount: number;
};

type ApiResponse<T> = {
  success: boolean;
  data: T;
  message?: string | string[];
};

const NOTIFICATION_PAGE_LIMIT = 20;

export async function getMyNotifications(
  page = 1,
  limit = NOTIFICATION_PAGE_LIMIT,
  signal?: AbortSignal,
): Promise<PatientNotificationList> {
  const query = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  const response = await authenticatedFetch(`/me/notifications?${query}`, {
    credentials: "include",
    signal,
  });

  let payload: ApiResponse<PatientNotificationList> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<PatientNotificationList>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success) {
    const message = payload?.message
      ? Array.isArray(payload.message)
        ? payload.message.join(", ")
        : payload.message
      : "Không thể tải danh sách thông báo.";
    throw new Error(message);
  }

  return payload.data;
}

export async function markNotificationRead(
  notificationId: string,
): Promise<PatientNotification> {
  const response = await authenticatedFetch(
    `/me/notifications/${encodeURIComponent(notificationId)}/read`,
    {
      method: "POST",
      credentials: "include",
    },
  );

  let payload: ApiResponse<PatientNotification> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<PatientNotification>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success) {
    const message = payload?.message
      ? Array.isArray(payload.message)
        ? payload.message.join(", ")
        : payload.message
      : "Không thể đánh dấu đã đọc.";
    throw new Error(message);
  }

  return payload.data;
}

export async function markAllNotificationsRead(): Promise<{
  updatedCount: number;
  unreadCount: number;
}> {
  const response = await authenticatedFetch("/me/notifications/read-all", {
    method: "POST",
    credentials: "include",
  });

  let payload: ApiResponse<{
    updatedCount: number;
    unreadCount: number;
  }> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<{
      updatedCount: number;
      unreadCount: number;
    }>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success) {
    const message = payload?.message
      ? Array.isArray(payload.message)
        ? payload.message.join(", ")
        : payload.message
      : "Không thể đánh dấu đã đọc tất cả thông báo.";
    throw new Error(message);
  }

  return payload.data;
}

