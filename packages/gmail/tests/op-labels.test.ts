import { describe, expect, test } from "bun:test";
import { OP_LABELS } from "../src/messages/messages";

describe("OP_LABELS", () => {
  test("unarchive only restores INBOX and never rescues trash or spam", () => {
    expect(OP_LABELS.unarchive).toEqual({
      addLabelIds: ["INBOX"],
      removeLabelIds: [],
    });
  });

  test("not spam is the one op that removes SPAM", () => {
    expect(OP_LABELS.notSpam).toEqual({
      addLabelIds: ["INBOX"],
      removeLabelIds: ["SPAM"],
    });
    expect(
      Object.entries(OP_LABELS)
        .filter(([, labels]) => labels.removeLabelIds.includes("SPAM"))
        .map(([op]) => op)
    ).toEqual(["notSpam"]);
  });
});
