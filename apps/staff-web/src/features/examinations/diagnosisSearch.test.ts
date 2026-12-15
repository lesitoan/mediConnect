import assert from "node:assert/strict";
import test from "node:test";
import { DIAGNOSIS_CATALOG, DIAGNOSIS_SPECIALTIES } from "./diagnosisCatalog";
import { searchDiagnoses } from "./diagnosisSearch";

test("curated ICD diagnoses cover all clinic specialties without duplicate codes", () => {
  assert.equal(
    new Set(DIAGNOSIS_CATALOG.map((item) => item.code)).size,
    DIAGNOSIS_CATALOG.length,
  );
  for (const specialty of Object.keys(DIAGNOSIS_SPECIALTIES))
    assert.ok(searchDiagnoses("", specialty).length >= 10, specialty);
  for (const item of DIAGNOSIS_CATALOG)
    assert.match(item.code, /^[A-Z]\d{2}(?:\.\d{1,4})?$/);
  assert.equal(
    searchDiagnoses("E78.0", "")[0].name,
    "Tăng cholesterol máu đơn thuần",
  );
});

test("diagnosis search accepts accentless words, whitespace and codes, within selected specialty", () => {
  assert.ok(
    searchDiagnoses("  viem   amydan ", "SPEC-ENT").some(
      (item) => item.code === "J03.9",
    ),
  );
  assert.equal(searchDiagnoses("H52.1", "SPEC-GEN").length, 0);
  assert.equal(searchDiagnoses("h52.1", "")[0].code, "H52.1");
});
