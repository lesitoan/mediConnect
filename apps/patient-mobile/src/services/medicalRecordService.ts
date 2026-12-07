import { apiRequest } from './apiClient';

export type AllergySeverity = 'MILD' | 'MODERATE' | 'SEVERE';

export type PatientAllergy = {
  id: string;
  recordType: 'MEDICAL_HISTORY' | 'ALLERGY';
  name: string;
  description: string | null;
  reaction: string | null;
  severity: AllergySeverity | null;
  status: 'PENDING_CONFIRMATION' | 'CONFIRMED';
  confirmedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

const ALLERGIES_PAGE_SIZE = 100;

export async function getPatientAllergies(
  signal?: AbortSignal,
): Promise<PatientAllergy[]> {
  const records: PatientAllergy[] = [];
  let page = 1;
  let pageRecords: PatientAllergy[];

  do {
    const query = new URLSearchParams({
      recordType: 'ALLERGY',
      page: String(page),
      limit: String(ALLERGIES_PAGE_SIZE),
    });
    pageRecords = await apiRequest<PatientAllergy[]>(
      `/me/medical-records?${query.toString()}`,
      { signal },
    );
    if (!Array.isArray(pageRecords)) {
      throw new Error('API trả về danh sách tiền sử dị ứng không hợp lệ.');
    }
    records.push(...pageRecords);
    page += 1;
  } while (pageRecords.length === ALLERGIES_PAGE_SIZE);

  return records;
}

export async function createPatientAllergy(input: {
  name: string;
  severity: AllergySeverity;
  description?: string;
  reaction?: string;
}): Promise<PatientAllergy> {
  return apiRequest<PatientAllergy>('/me/medical-records', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}
