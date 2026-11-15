import { describe, expect, test } from "bun:test";
import { OP_LABELS } from "../src/messages/messages";

describe("OP_LABELS", () => {
  test("unarchive only restores INBOX and never rescues trash or spam", () => {
    expect(OP_LABELS.unarchive).toEqual({
      addLabelIds: ["INBOX"],
      removeLabelIds: [],
    });
    expect(
      Object.values(OP_LABELS).flatMap((labels) => labels.removeLabelIds)
    ).not.toContain("SPAM");
  });
});
