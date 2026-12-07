import { apiRequest } from './apiClient';

export type SpecialtyIconKey =
  | 'STETHOSCOPE'
  | 'HEART_PULSE'
  | 'SMILE'
  | 'SKIN'
  | 'SPINE'
  | 'EAR'
  | 'MATERNITY'
  | 'DIGESTIVE';

export type SpecialtyService = {
  id: string;
  name: string;
  description: string;
  iconKey: SpecialtyIconKey;
  minFee: number | null;
};

export type Specialty = {
  id: string;
  name: string;
  doctorCount?: number;
  roomCode?: string | null;
  iconKey: SpecialtyIconKey;
  services: SpecialtyService[];
};

export type SpecialtyCatalog = {
  totalCount: number;
  popular: Specialty[];
};

type SpecialtyResponse = {
  id: string;
  name: string;
  description?: string | null;
  roomCode?: string | null;
  consultationFee?: string | number | null;
};

const SPECIALTY_PAGE_SIZE = 100;

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .toLowerCase();
}

function getIconKey(name: string): SpecialtyIconKey {
  const normalizedName = normalizeText(name);
  if (/tim mach|cardio/.test(normalizedName)) return 'HEART_PULSE';
  if (/nhi|pediatr/.test(normalizedName)) return 'SMILE';
  if (/da lieu|dermat/.test(normalizedName)) return 'SKIN';
  if (/co xuong khop|xuong khop|orthop/.test(normalizedName)) return 'SPINE';
  if (/tai mui hong|otorhin/.test(normalizedName)) return 'EAR';
  if (/san phu|phu khoa|obstet|gyne/.test(normalizedName)) return 'MATERNITY';
  if (/tieu hoa|digest/.test(normalizedName)) return 'DIGESTIVE';
  return 'STETHOSCOPE';
}

function mapSpecialty(item: SpecialtyResponse): Specialty {
  const iconKey = getIconKey(item.name);
  const parsedFee =
    item.consultationFee === null || item.consultationFee === undefined
      ? null
      : Number(item.consultationFee);
  const minFee = parsedFee !== null && Number.isFinite(parsedFee) ? parsedFee : null;

  return {
    id: item.id,
    name: item.name,
    roomCode: item.roomCode,
    iconKey,
    services: [
      {
        id: item.id,
        name: item.name,
        description: item.description ?? '',
        iconKey,
        minFee,
      },
    ],
  };
}

export async function getSpecialtyCatalog(): Promise<SpecialtyCatalog> {
  const items = await apiRequest<SpecialtyResponse[]>(
    `/specialties?page=1&limit=${SPECIALTY_PAGE_SIZE}`,
    {},
    { authRequired: false },
  );
  const popular = items.map(mapSpecialty);
  return { totalCount: popular.length, popular };
}
