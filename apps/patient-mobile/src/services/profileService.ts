import { ApiClientError, apiRequest } from './apiClient';

export type Profile = {
  id: string;
  fullName: string;
  code: string;
  phone: string;
  isSelf: boolean;
  birthDate?: string | null;
  gender?: string | null;
  nationalId?: string | null;
  address?: string | null;
};

type PatientProfileResponse = {
  id: string;
  patientCode?: string | null;
  fullName: string;
  phone?: string | null;
  dateOfBirth?: string | null;
  gender?: string | null;
  nationalId?: string | null;
  address?: string | null;
};

export async function getProfiles(): Promise<Profile[]> {
  return getBookingProfiles();
}

export async function getBookingProfiles(): Promise<Profile[]> {
  let patient: PatientProfileResponse;
  try {
    patient = await apiRequest<PatientProfileResponse>('/me/patient-profile');
  } catch (error) {
    if (error instanceof ApiClientError && error.status === 404) return [];
    throw error;
  }

  return [
    {
      id: patient.id,
      fullName: patient.fullName,
      code: patient.patientCode ?? '',
      phone: patient.phone ?? '',
      isSelf: true,
      birthDate: patient.dateOfBirth,
      gender: patient.gender,
      nationalId: patient.nationalId,
      address: patient.address,
    },
  ];
}