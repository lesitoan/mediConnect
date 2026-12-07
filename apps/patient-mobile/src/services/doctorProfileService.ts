import { ApiClientError, apiRequest } from './apiClient';

export type StrengthIconKey =
  | 'CORONARY'
  | 'HYPERTENSION'
  | 'HEART_FAILURE'
  | 'DOPPLER'
  | 'INTERVENTION';

export type DoctorStrength = {
  id: string;
  label: string;
  iconKey: StrengthIconKey;
};

export type DoctorProfile = {
  id: string;
  fullName: string;
  academicTitle: string;
  position: string;
  hospitalName: string;
  rating: number | null;
  reviewCount: number | null;
  experienceYears: number | null;
  treatedCases: number | null;
  introduction: string;
  strengths: DoctorStrength[];
  clinicName: string;
  clinicAddress: string;
  photoUrl?: string;
};

type PublicDoctorProfile = {
  id?: string;
  academicTitle?: string | null;
  qualification?: string | null;
  bio?: string | null;
  avatarUrl?: string | null;
  specialty?: {
    name?: string | null;
    roomCode?: string | null;
  } | null;
  user?: {
    fullName?: string | null;
  } | null;
};

function mapDoctorProfile(doctorId: string, value: PublicDoctorProfile): DoctorProfile {
  const roomCode = value.specialty?.roomCode?.trim();
  const academicTitle =
    value.academicTitle?.trim() || value.qualification?.trim() || 'Bác sĩ';
  const name = value.user?.fullName?.trim() || 'Bác sĩ';
  return {
    id: value.id ?? doctorId,
    fullName: `${academicTitle} ${name}`,
    academicTitle,
    position: value.specialty?.name?.trim() || 'Chưa cập nhật chuyên khoa',
    hospitalName: '',
    rating: null,
    reviewCount: null,
    experienceYears: null,
    treatedCases: null,
    introduction: value.bio?.trim() || 'Chưa cập nhật thông tin chuyên môn.',
    strengths: [],
    clinicName: roomCode ? `Phòng ${roomCode}` : 'Chưa cập nhật',
    clinicAddress: 'Chưa cập nhật địa chỉ',
    photoUrl: value.avatarUrl || undefined,
  };
}

export async function getDoctorProfile(
  doctorId: string,
  signal?: AbortSignal,
): Promise<DoctorProfile | null> {
  try {
    const doctor = await apiRequest<PublicDoctorProfile>(
      `/providers/${encodeURIComponent(doctorId)}`,
      { signal },
      { authRequired: false },
    );
    return mapDoctorProfile(doctorId, doctor);
  } catch (error) {
    if (error instanceof ApiClientError && error.status === 404) return null;
    throw error;
  }
}
