import {
  apiRequest,
  getApiErrorMessage,
  type MobileTokens,
} from './apiClient';
import { clearTokens, saveTokens } from './tokenStorage';

export type OtpPurpose = 'REGISTER' | 'RESET_PASSWORD';

export type OtpChallenge = {
  challengeId: string;
  channel: 'EMAIL' | 'PHONE';
  expiresIn: number;
  retryAfter: number;
  message: string;
  developmentCode?: string;
};

type OtpVerification = {
  purpose: OtpPurpose;
  activated?: boolean;
  resetToken?: string;
  expiresIn?: number;
};

export type CurrentUser = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: string;
};

function normalizeContact(contact: string): { email: string } | { phone: string } {
  const value = contact.trim();
  if (value.includes('@')) return { email: value.toLowerCase() };

  const phone = value.replace(/[ -]/g, '');
  if (phone.startsWith('0')) return { phone: `+84${phone.slice(1)}` };
  if (phone.startsWith('84')) return { phone: `+${phone}` };
  return { phone };
}

export async function getCurrentUser(): Promise<CurrentUser> {
  return apiRequest<CurrentUser>('/me');
}

export async function authenticatePatient(
  contact: string,
  password: string,
): Promise<CurrentUser> {
  const tokens = await apiRequest<MobileTokens>(
    '/authentication/login',
    {
      method: 'POST',
      body: JSON.stringify({
        ...normalizeContact(contact),
        password,
        clientType: 'MOBILE',
      }),
    },
    { authRequired: false },
  );

  try {
    await saveTokens(tokens.accessToken, tokens.refreshToken);
    const user = await getCurrentUser();
    if (user.role !== 'PATIENT') {
      throw new Error('Tài khoản này không có quyền truy cập cổng bệnh nhân.');
    }
    return user;
  } catch (error) {
    await clearTokens();
    throw error;
  }
}

export async function registerPatient(input: {
  name: string;
  phone: string;
  password: string;
}): Promise<OtpChallenge> {
  return apiRequest<OtpChallenge>(
    '/authentication/register',
    {
      method: 'POST',
      body: JSON.stringify({
        ...input,
        ...normalizeContact(input.phone),
      }),
    },
    { authRequired: false },
  );
}

export async function verifyRegistrationOtp(
  challengeId: string,
  otp: string,
): Promise<void> {
  const result = await apiRequest<OtpVerification>(
    '/authentication/verify',
    { method: 'POST', body: JSON.stringify({ challengeId, otp }) },
    { authRequired: false },
  );
  if (result.purpose !== 'REGISTER' || result.activated !== true) {
    throw new Error('Không thể kích hoạt tài khoản.');
  }
}

export async function forgotPassword(contact: string): Promise<OtpChallenge> {
  return apiRequest<OtpChallenge>(
    '/authentication/forgot_password',
    {
      method: 'POST',
      body: JSON.stringify(normalizeContact(contact)),
    },
    { authRequired: false },
  );
}

export async function resendOtp(
  contact: string,
  purpose: OtpPurpose,
): Promise<OtpChallenge> {
  return apiRequest<OtpChallenge>(
    '/authentication/send_otp',
    {
      method: 'POST',
      body: JSON.stringify({ ...normalizeContact(contact), purpose }),
    },
    { authRequired: false },
  );
}

export async function verifyResetOtp(
  challengeId: string,
  otp: string,
): Promise<string> {
  const result = await apiRequest<OtpVerification>(
    '/authentication/verify',
    { method: 'POST', body: JSON.stringify({ challengeId, otp }) },
    { authRequired: false },
  );
  if (result.purpose !== 'RESET_PASSWORD' || !result.resetToken) {
    throw new Error('Không thể xác thực mã OTP đặt lại mật khẩu.');
  }
  return result.resetToken;
}

export async function resetPassword(
  resetToken: string,
  password: string,
): Promise<void> {
  await apiRequest<{ message: string }>(
    '/authentication/reset_password',
    {
      method: 'POST',
      body: JSON.stringify({ resetToken, password }),
    },
    { authRequired: false },
  );
  await clearTokens();
}

export async function changePassword(
  currentPassword: string,
  password: string,
): Promise<void> {
  await apiRequest<{ message: string }>('/authentication/change_password', {
    method: 'POST',
    body: JSON.stringify({ currentPassword, password }),
  });
  await clearTokens();
}

export async function logoutPatient(): Promise<void> {
  try {
    await apiRequest<{ message: string }>('/authentication/logout', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  } finally {
    await clearTokens();
  }
}

export { getApiErrorMessage };
