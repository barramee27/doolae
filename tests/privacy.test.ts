import assert from "node:assert/strict";
import { test } from "node:test";
import { coachTopics, safeFactors, safeSymptoms } from "../convex/coachPrivacy.ts";

test("coach transmits fixed topics, never raw contact details or chat history", () => {
  const topics = coachTopics(
    "I am Example Person, example@example.org 081-123-4567. Can I run 8km outdoors in Chiang Mai?",
  );
  assert.equal(topics, "Chiang Mai, running, outdoors, distance 8 km");
  assert.equal(coachTopics("สวัสดีครับ ผมชื่อตัวอย่าง 0985554444 เชียงใหม่วิ่งได้ไหม"), "Chiang Mai, running");
  assert.deepEqual(safeFactors(["copd", "person@example.org"]), ["copd"]);
  assert.deepEqual(safeSymptoms(["eye_irritation", "0812345678"]), ["eye_irritation"]);
  assert.doesNotMatch(coachTopics("do not log a cough"), /log symptom check-in/);
});
