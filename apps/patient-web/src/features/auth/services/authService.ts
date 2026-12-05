import { authenticatedFetch } from "./authenticatedFetch";

type ApiResponse<T> = {
  success: boolean;
  data: T;
};

type ApiErrorResponse = {
  message?: string | string[];
  code?: string;
};

type CurrentUser = {
  name: string;
  role: string;
};

export type AuthenticatedUser = CurrentUser;

export class AuthApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
  }
}

export function getAuthErrorMessage(error: unknown, fallback: string) {
  if (!(error instanceof Error)) return fallback;
  if (
    error instanceof AuthApiError &&
    error.status === 503 &&
    error.message === "ZALO OTP delivery is not configured"
  ) {
    return "Hệ thống chưa cấu hình gửi mã OTP qua Zalo. Vui lòng liên hệ quản trị viên.";
  }
  if (error.message === "Unable to send OTP. Try again later") {
    return "Không thể gửi mã OTP lúc này. Vui lòng thử lại sau.";
  }
  return error.message;
}

export type OtpChallenge = {
  challengeId: string;
  channel: "EMAIL" | "PHONE";
  expiresIn: number;
  retryAfter: number;
};

type OtpVerification = {
  purpose: "REGISTER" | "RESET_PASSWORD";
  activated?: boolean;
  resetToken?: string;
};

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
      `Không thể kết nối API tại ${API_URL}. Hãy khởi động backend và kiểm tra cấu hình.`,
    );
  }

  let payload: (ApiResponse<T> & ApiErrorResponse) | null = null;
  try {
    payload = (await response.json()) as ApiResponse<T> & ApiErrorResponse;
  } catch {
    payload = null;
  }
  if (!response.ok) {
    const message = Array.isArray(payload?.message)
      ? payload.message.join(", ")
      : payload?.message || "Không thể kết nối đến hệ thống";
    throw new AuthApiError(message, response.status, payload?.code);
  }
  if (!payload) {
    throw new Error("Phản hồi từ máy chủ không hợp lệ.");
  }
  return payload.data;
}

export async function getCurrentUser() {
  return request<AuthenticatedUser>("/me");
}

export async function registerPatient(input: {
  name: string;
  phone: string;
  password: string;
}) {
  return request<OtpChallenge>("/authentication/register", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function verifyRegistrationOtp(challengeId: string, otp: string) {
  const result = await request<OtpVerification>("/authentication/verify", {
    method: "POST",
    body: JSON.stringify({ challengeId, otp }),
  });
  if (result.purpose !== "REGISTER" || result.activated !== true) {
    throw new Error("Không thể kích hoạt tài khoản.");
  }
}

export async function resendRegistrationOtp(identifier: string) {
  const contact = identifier.trim();
  const normalizedPhone = contact.replace(/[\s.-]+/g, "");
  return request<OtpChallenge>("/authentication/send_otp", {
    method: "POST",
    body: JSON.stringify({
      ...(contact.includes("@") ? { email: contact } : { phone: normalizedPhone }),
      purpose: "REGISTER",
    }),
  });
}

export async function authenticatePatient(
  identifier: string,
  password: string,
) {
  const contact = identifier.trim();
  const normalizedPhone = contact.replace(/[\s.-]+/g, "");
  await request("/authentication/login", {
    method: "POST",
    body: JSON.stringify({
      ...(contact.includes("@") ? { email: contact } : { phone: normalizedPhone }),
      password,
      clientType: "WEB",
    }),
  });

  const user = await getCurrentUser();
  if (user.role !== "PATIENT") {
    await logoutPatient().catch(() => undefined);
    throw new Error("Tài khoản này không có quyền truy cập cổng bệnh nhân.");
  }
  return user;
}

export async function changePassword(
  currentPassword: string,
  password: string,
) {
  return request<{ message: string }>("/authentication/change_password", {
    method: "POST",
    body: JSON.stringify({ currentPassword, password }),
  });
}

export async function logoutPatient() {
  return request<{ message: string }>("/authentication/logout", {
    method: "POST",
    body: JSON.stringify({}),
  });
}
