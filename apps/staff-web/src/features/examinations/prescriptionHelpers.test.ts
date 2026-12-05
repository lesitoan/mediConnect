import assert from "node:assert/strict";
import test from "node:test";
import { calculatePrescriptionQuantity } from "./prescriptionHelpers";

test("quantity uses only explicit discrete units and daily frequencies entered by doctor", () => {
  assert.equal(calculatePrescriptionQuantity("1 viên", "Ngày 2 lần", 7), 14);
  assert.equal(calculatePrescriptionQuantity("0,5 viên", "Ngày 2 lần", 7), 7);
  assert.equal(calculatePrescriptionQuantity("2 gói", "Ngày 3 lần", 5), 30);
  for (const [dose, frequency, days] of [
    ["5 ml", "Ngày 2 lần", 7],
    ["1 viên", "Khi cần", 7],
    ["1", "Ngày 2 lần", 7],
    ["0,5 viên", "Ngày 1 lần", 7],
    ["1 viên", "Ngày 2 lần", 1.5],
    ["1 viên", "Ngày 2 lần", NaN],
    ["1 viên", "Ngày 2 lần", 0],
    ["10000 viên", "Ngày 4 lần", 10],
  ] as const)
    assert.equal(calculatePrescriptionQuantity(dose, frequency, days), null);
});
