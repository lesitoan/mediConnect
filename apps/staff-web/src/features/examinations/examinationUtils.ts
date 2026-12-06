import type { Examination, LabOrderItem } from "./types/examinationTypes";
export function getLabProgress(orders: readonly LabOrderItem[] = []) {
  const completed = orders.filter(
    (order) => order.status === "COMPLETED",
  ).length;
  return {
    completed,
    total: orders.length,
    isComplete: orders.length > 0 && completed === orders.length,
  };
}
export function canReopenAfterResults(item: Examination): boolean {
  return (
    item.status === "WAITING_RESULTS" &&
    item.isLocked !== true &&
    getLabProgress(item.labOrderItems).isComplete
  );
}

export function removeSavedDraftChanges(
  draft: Partial<Examination>,
  saved: Partial<Examination>,
): Partial<Examination> {
  return Object.fromEntries(
    Object.entries(draft).filter(
      ([key, value]) =>
        !Object.hasOwn(saved, key) ||
        !Object.is(value, saved[key as keyof Examination]),
    ),
  );
}

export function filterExaminations(
  items: Examination[],
  filters: { search: string; status: string; date: string },
) {
  const search = filters.search.trim().toLocaleLowerCase("vi-VN");
  return items.filter(
    (item) =>
      (!filters.date || item.date === filters.date) &&
      (filters.status === "ALL" || item.status === filters.status) &&
      `${item.patientName} ${item.patientCode} ${item.appointmentCode ?? ""} ${item.id}`
        .toLocaleLowerCase("vi-VN")
        .includes(search),
  );
}
export function canCompleteExamination(item: Examination): boolean {
  return (
    item.status === "IN_PROGRESS" &&
    !!item.clinicalNotes.trim() &&
    !!item.diagnosis.trim()
  );
}

export function applyExaminationChanges(
  item: Examination,
  changes: Partial<Examination>,
): Examination {
  if (item.status === "COMPLETED" || item.status === "WAITING_PAYMENT")
    return item;
  if (changes.status === "COMPLETED" && !canCompleteExamination(item))
    return item;
  return { ...item, ...changes, id: item.id };
}
