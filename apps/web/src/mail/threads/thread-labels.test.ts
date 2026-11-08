import { describe, expect, test } from "bun:test";
import { NEEDS_REPLY } from "@/components/dev/mail/fixtures/mail-fixtures-needs-reply";
import {
  CUSTOMERS_ID,
  INTROS_ID,
  INVESTORS_ID,
} from "@/components/dev/settings/label-fixtures";
import { withLabel, withThreadLabel } from "@/mail/threads/thread-labels";

describe("withThreadLabel", () => {
  const priya = NEEDS_REPLY.find((detail) => detail.thread.id === "mthr_priya");
  if (!priya) {
    throw new Error("missing mthr_priya fixture");
  }

  test("always applies the label and records the override", () => {
    const next = withThreadLabel(priya, INVESTORS_ID, true);
    expect(next.thread.labels).toEqual([INTROS_ID, CUSTOMERS_ID, INVESTORS_ID]);
    expect(next.sender.labelOverrides).toEqual([
      { labelId: CUSTOMERS_ID, mode: "always" },
      { labelId: INVESTORS_ID, mode: "always" },
    ]);
  });

  test("clearing drops the override and leaves the labels to Avazal", () => {
    const next = withThreadLabel(priya, CUSTOMERS_ID, null);
    expect(next.thread.labels).toEqual([INTROS_ID, CUSTOMERS_ID]);
    expect(next.sender.labelOverrides).toEqual([
      { labelId: INVESTORS_ID, mode: "never" },
    ]);
  });
});

describe("withLabel", () => {
  test("applies once", () => {
    expect(withLabel([INVESTORS_ID], INVESTORS_ID, true)).toEqual([
      INVESTORS_ID,
    ]);
  });

  test("removes", () => {
    expect(withLabel([INVESTORS_ID], INVESTORS_ID, false)).toEqual([]);
  });
});
