export const PRESCRIPTION_FREQUENCIES = [
  "Ngày 1 lần",
  "Ngày 2 lần",
  "Ngày 3 lần",
  "Ngày 4 lần",
];

// Only count discrete units with an explicit daily frequency; liquids and as-needed doses stay manual.
export function calculatePrescriptionQuantity(
  dose: string,
  frequency: string,
  days: number,
): number | null {
  const match = /^(\d+(?:[.,]\d+)?)\s+(viên|gói)$/i.exec(dose.trim());
  const times = PRESCRIPTION_FREQUENCIES.indexOf(frequency) + 1;
  if (!match || !times || !Number.isInteger(days) || days < 1 || days > 10000)
    return null;
  const quantity = Number(match[1].replace(",", ".")) * times * days;
  return Number.isInteger(quantity) && quantity > 0 && quantity <= 10000
    ? quantity
    : null;
}
