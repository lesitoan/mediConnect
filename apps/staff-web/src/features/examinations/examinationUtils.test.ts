import assert from "node:assert/strict";
import test from "node:test";
import {
  applyExaminationChanges,
  canCompleteExamination,
  filterExaminations,
  removeSavedDraftChanges,
} from "./examinationUtils";
import type { Examination } from "./types/examinationTypes";

const makeExamination = (overrides: Partial<Examination>): Examination => ({
  id: "PK-0000",
  patientName: "Bệnh nhân mẫu",
  patientCode: "BN-00000",
  demographics: "Nữ, 30 tuổi",
  queueNumber: "01",
  room: "P101",
  date: "2026-03-19",
  shift: "Sáng",
  status: "IN_PROGRESS",
  allergy: "Không",
  history: "Không",
  complaint: "Đau họng",
  clinicalNotes: "",
  diagnosis: "",
  prescription: "",
  labOrders: "",
  followUpDate: "",
  transfer: "",
  ...overrides,
});

const items: Examination[] = [
  makeExamination({
    id: "PK-8896",
    patientName: "Nguyễn Thu Hà",
    patientCode: "BN-08416",
    status: "IN_PROGRESS",
    clinicalNotes: "Họng đỏ, không sốt",
    diagnosis: "Viêm họng cấp",
  }),
  makeExamination({
    id: "PK-8897",
    patientName: "Trần Văn Bình",
    patientCode: "BN-08417",
    status: "WAITING_RESULTS",
  }),
  makeExamination({
    id: "PK-8898",
    patientName: "Lê Minh Châu",
    patientCode: "BN-08418",
    status: "PAUSED",
  }),
];

test("saving keeps edits made to the same field while the request was pending", () => {
  const draft = { clinicalNotes: "New notes", complaint: "New complaint" };
  const result = removeSavedDraftChanges(draft, { clinicalNotes: "Old notes" });
  assert.deepEqual(result, draft);
});

test("saving clears only unchanged fields that were sent", () => {
  const draft = {
    diagnosis: "I10 — Tăng huyết áp",
    clinicalNotes: "New notes",
  };
  const result = removeSavedDraftChanges(draft, { diagnosis: draft.diagnosis });
  assert.deepEqual(result, { clinicalNotes: "New notes" });
  assert.equal(draft.diagnosis, "I10 — Tăng huyết áp");
});

test("saving preserves unrelated undefined fields and an edit cleared to empty", () => {
  assert.deepEqual(
    removeSavedDraftChanges(
      { clinicalNotes: "", patientAdvice: undefined },
      { clinicalNotes: "Old notes" },
    ),
    { clinicalNotes: "", patientAdvice: undefined },
  );
});
test("combines patient name/code, status and date filters without mutating records", () => {
  assert.equal(
    filterExaminations(items, {
      search: " thu hà ",
      status: "ALL",
      date: "",
    })[0].id,
    "PK-8896",
  );
  assert.equal(
    filterExaminations(items, {
      search: "BN-08417",
      status: "WAITING_RESULTS",
      date: "2026-03-19",
    }).length,
    1,
  );
  assert.equal(
    filterExaminations(items, {
      search: "",
      status: "PAUSED",
      date: "2026-03-20",
    }).length,
    0,
  );
  assert.equal(items.length, 3);
});
test("completion needs clinical notes and a diagnosis, and completed records stay locked", () => {
  assert.equal(canCompleteExamination(items[0]), true);
  assert.equal(canCompleteExamination({ ...items[0], diagnosis: "  " }), false);
  assert.equal(
    canCompleteExamination({ ...items[0], clinicalNotes: "  " }),
    false,
  );
  assert.equal(canCompleteExamination(items[1]), false);
  assert.equal(
    applyExaminationChanges(items[1], { status: "COMPLETED" }),
    items[1],
  );
  const completed = applyExaminationChanges(items[0], { status: "COMPLETED" });
  assert.equal(completed.status, "COMPLETED");
  assert.equal(
    applyExaminationChanges(completed, {
      clinicalNotes: "replacement",
      status: "IN_PROGRESS",
    }),
    completed,
  );
  assert.equal(items[0].status, "IN_PROGRESS");
});
