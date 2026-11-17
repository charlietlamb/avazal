import { expect, test } from "bun:test";
import { jobLogTag } from "../src/job-log-tag";

test("extracts only the string job tag", () => {
  expect(jobLogTag('{"_tag":"ChatReconcile","body":"canary"}')).toBe(
    "ChatReconcile"
  );
});

test("uses unknown for invalid JSON and missing or non-string tags", () => {
  for (const body of ["", "invalid", "null", "[]", "{}", '{"_tag":1}']) {
    expect(jobLogTag(body)).toBe("unknown");
  }
});
