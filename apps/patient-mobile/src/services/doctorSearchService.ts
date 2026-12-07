import { apiRequest } from './apiClient';
import { getClinicDateKey, getPublicAvailability } from './scheduleService';

export type SearchSpecialty = {
  id: string;
  name: string;
  sub: string;
  code: string;
};

export type SearchDoctor = {
  id: string;
  name: string;
  specialtyId: string;
  degree: string;
  isProfessor: boolean;
  experienceYears: number | null;
  position: string;
  rating: number | null;
  reviews: number | null;
  availability: 'today' | 'tomorrow' | 'unavailable';
  avatarUri?: string;
};

type PublicSpecialty = {
  id: string;
  code?: string | null;
  name?: string | null;
  roomCode?: string | null;
};

type PublicDoctor = {
  id: string;
  academicTitle?: string | null;
  qualification?: string | null;
  avatarUrl?: string | null;
  specialty?: {
    id?: string | null;
    name?: string | null;
  } | null;
  user?: {
    fullName?: string | null;
  } | null;
};

const PAGE_LIMIT = 100;

async function getAllPages<T>(
  path: string,
  signal?: AbortSignal,
): Promise<T[]> {
  const items: T[] = [];
  let page = 1;
  let pageItems: T[];

  do {
    const separator = path.includes('?') ? '&' : '?';
    pageItems = await apiRequest<T[]>(
      `${path}${separator}page=${page}&limit=${PAGE_LIMIT}`,
      { signal },
      { authRequired: false },
    );
    items.push(...pageItems);
    page += 1;
  } while (pageItems.length === PAGE_LIMIT);

  return items;
}

export async function getSearchSpecialties(
  signal?: AbortSignal,
): Promise<SearchSpecialty[]> {
  const specialties = await getAllPages<PublicSpecialty>('/specialties', signal);
  return specialties.map((specialty) => ({
    id: specialty.id,
    name: specialty.name?.trim() || 'Chuyên khoa',
    sub: specialty.roomCode?.trim()
      ? `Phòng ${specialty.roomCode.trim()}`
      : specialty.code?.trim() || 'Chuyên khoa',
    code: specialty.code?.trim() || '',
  }));
}

async function getProviders(
  search: string,
  specialtyId: string | null,
  signal?: AbortSignal,
): Promise<PublicDoctor[]> {
  const query = new URLSearchParams();
  if (search.trim()) query.set('search', search.trim());
  if (specialtyId) query.set('specialtyId', specialtyId);
  const queryString = query.toString();
  return getAllPages<PublicDoctor>(
    `/providers${queryString ? `?${queryString}` : ''}`,
    signal,
  );
}

export async function getSearchDoctors(
  search: string,
  specialtyId: string | null,
  matchingSpecialtyIds: string[],
  signal?: AbortSignal,
): Promise<SearchDoctor[]> {
  const searchTerm = search.trim();
  const providerLists = await Promise.all([
    getProviders(searchTerm, specialtyId, signal),
    ...(searchTerm
      ? matchingSpecialtyIds
          .filter((id) => id !== specialtyId)
          .map((id) => getProviders('', id, signal))
      : []),
  ]);
  const doctorsById = new Map<string, PublicDoctor>();
  providerLists.flat().forEach((doctor) => doctorsById.set(doctor.id, doctor));
  const doctors = Array.from(doctorsById.values());
  if (!doctors.length) return [];

  const todayKey = getClinicDateKey(new Date());
  const tomorrow = new Date(`${todayKey}T12:00:00`);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowKey = [
    tomorrow.getFullYear(),
    String(tomorrow.getMonth() + 1).padStart(2, '0'),
    String(tomorrow.getDate()).padStart(2, '0'),
  ].join('-');
  const slots = await getPublicAvailability(
    todayKey,
    tomorrowKey,
    specialtyId ? { specialtyId } : {},
    signal,
  );
  const availabilityByDoctor = new Map<string, 'today' | 'tomorrow'>();

  slots.forEach((slot) => {
    const dateKey = getClinicDateKey(new Date(slot.startsAt));
    const availability = dateKey === todayKey ? 'today' : 'tomorrow';
    const current = availabilityByDoctor.get(slot.doctor.id);
    if (availability === 'today' || !current) {
      availabilityByDoctor.set(slot.doctor.id, availability);
    }
  });

  return doctors.map((doctor) => {
    const degree =
      doctor.academicTitle?.trim() || doctor.qualification?.trim() || 'Bác sĩ';
    const fullName = doctor.user?.fullName?.trim() || 'Bác sĩ';
    return {
      id: doctor.id,
      name: `${degree} ${fullName}`,
      specialtyId: doctor.specialty?.id || '',
      degree,
      isProfessor: /giáo sư|professor|\bgs\b/i.test(degree),
      experienceYears: null,
      position: doctor.specialty?.name?.trim() || 'Chưa cập nhật chuyên khoa',
      rating: null,
      reviews: null,
      availability: availabilityByDoctor.get(doctor.id) || 'unavailable',
      avatarUri: doctor.avatarUrl || undefined,
    };
  });
}
