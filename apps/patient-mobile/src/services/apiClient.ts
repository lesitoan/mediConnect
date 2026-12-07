import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  saveTokens,
} from './tokenStorage';

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
  message?: string | string[];
  code?: string;
};

export type MobileTokens = {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn: number;
  sessionId: string;
  refreshExpiresIn: number;
};

type ApiRequestOptions = {
  authRequired?: boolean;
};

export class ApiClientError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

const API_URL =
  process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '') ||
  'http://localhost:4000/api/v1';

let onAuthExpired: (() => void) | undefined;
let refreshPromise: Promise<string | null> | null = null;

export function setAuthExpiredCallback(callback?: () => void): void {
  onAuthExpired = callback;
}

function getErrorMessage(payload: Partial<ApiEnvelope<unknown>>): string {
  if (Array.isArray(payload.message)) return payload.message.join(', ');
  return payload.message || 'Không thể kết nối đến hệ thống.';
}

async function parseResponse<T>(response: Response): Promise<T> {
  let payload: ApiEnvelope<T>;
  try {
    payload = (await response.json()) as ApiEnvelope<T>;
  } catch {
    throw new Error('API trả về dữ liệu không hợp lệ.');
  }

  if (!response.ok || payload.success !== true) {
    throw new ApiClientError(
      getErrorMessage(payload),
      response.status,
      payload.code,
    );
  }
  return payload.data;
}

function createHeaders(init: RequestInit, accessToken?: string): Headers {
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  headers.delete('Authorization');
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  return headers;
}

function requestRaw(
  path: string,
  init: RequestInit,
  accessToken?: string,
): Promise<Response> {
  return fetch(`${API_URL}${path}`, {
    ...init,
    credentials: 'include',
    headers: createHeaders(init, accessToken),
  });
}

async function invalidateSession(): Promise<void> {
  try {
    await clearTokens();
  } finally {
    onAuthExpired?.();
  }
}

async function refreshAccessToken(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const refreshToken = await getRefreshToken();
        if (!refreshToken) {
          await invalidateSession();
          return null;
        }

        const response = await requestRaw(
          '/authentication/refresh',
          {
            method: 'POST',
            body: JSON.stringify({ refreshToken }),
          },
        );
        const tokens = await parseResponse<MobileTokens>(response);
        await saveTokens(tokens.accessToken, tokens.refreshToken);
        return tokens.accessToken;
      } catch {
        await invalidateSession();
        return null;
      }
    })().finally(() => {
      refreshPromise = null;
    });
  }

  return refreshPromise;
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
  options: ApiRequestOptions = {},
): Promise<T> {
  const authRequired = options.authRequired ?? true;
  const accessToken = await getAccessToken();
  const response = await requestRaw(path, init, accessToken ?? undefined);

  try {
    return await parseResponse<T>(response);
  } catch (error) {
    if (
      !authRequired ||
      !(error instanceof ApiClientError) ||
      error.status !== 401
    ) {
      throw error;
    }

    const refreshedToken = await refreshAccessToken();
    if (!refreshedToken) throw error;

    const retryResponse = await requestRaw(path, init, refreshedToken);
    try {
      return await parseResponse<T>(retryResponse);
    } catch (retryError) {
      if (retryError instanceof ApiClientError && retryError.status === 401) {
        await invalidateSession();
      }
      throw retryError;
    }
  }
}

export function getApiErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) {
    if (error.status === 429) {
      return 'Bạn đã gửi yêu cầu quá nhiều lần. Vui lòng chờ rồi thử lại.';
    }
    if (error.status === 400 && /otp|challenge|expired/i.test(error.message)) {
      return 'Mã OTP không đúng hoặc đã hết hạn. Vui lòng kiểm tra hoặc gửi mã mới.';
    }
    if (
      error.status === 503 &&
      /otp|sms|zalo/i.test(error.message)
    ) {
      return 'Hệ thống hiện không thể gửi mã xác thực. Vui lòng thử lại sau.';
    }
    return error.message;
  }

  if (error instanceof TypeError) {
    return 'Không thể kết nối đến hệ thống. Vui lòng thử lại sau.';
  }
  return error instanceof Error ? error.message : fallback;
}
