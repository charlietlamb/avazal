import { describe, expect, test } from "bun:test";
import { FIXTURE_LABELS } from "@/components/dev/settings/label-fixtures";
import { nextLabelColor } from "@/mail/label-colors";

describe("nextLabelColor", () => {
  test("skips colors already in use", () => {
    expect(nextLabelColor(FIXTURE_LABELS)).toBe("blue");
  });
});
