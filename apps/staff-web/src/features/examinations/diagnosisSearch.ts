import { DIAGNOSIS_CATALOG } from "./diagnosisCatalog";

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .trim();
}

export function searchDiagnoses(query: string, specialty: string) {
  const terms = normalize(query).split(/\s+/);
  return DIAGNOSIS_CATALOG.filter(
    (diagnosis) =>
      (!specialty || diagnosis.specialties.includes(specialty)) &&
      terms.every((term) =>
        normalize(`${diagnosis.code} ${diagnosis.name}`).includes(term),
      ),
  );
}
