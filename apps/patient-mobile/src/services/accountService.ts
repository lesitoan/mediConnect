import { apiRequest } from './apiClient';

export type AccountGender = 'MALE' | 'FEMALE' | 'OTHER';

export type PatientProfile = {
  patientCode: string;
  nationalId: string | null;
  dateOfBirth: string | null;
  gender: AccountGender | null;
  address: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  fullName: string;
  email: string | null;
  phone: string | null;
};

export type AccountProfile = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  patientProfile: PatientProfile;
};

export type PersonalInfoPayload = {
  nationalId: string | null;
  dateOfBirth: string | null;
  gender: AccountGender | null;
  address: string | null;
};

export async function getPersonalInfo(): Promise<AccountProfile> {
  const [user, patientProfile] = await Promise.all([
    apiRequest<Omit<AccountProfile, 'patientProfile'>>('/me'),
    apiRequest<PatientProfile>('/me/patient-profile'),
  ]);
  return { ...user, patientProfile };
}

export async function updatePersonalInfo(
  payload: PersonalInfoPayload,
): Promise<PatientProfile> {
  const response = await apiRequest<{ patientProfile?: PatientProfile }>('/me', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  if (!response.patientProfile) {
    throw new Error('API không trả về hồ sơ bệnh nhân sau khi cập nhật.');
  }
  return response.patientProfile;
}

