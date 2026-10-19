import { describe, expect, test } from "bun:test";
import { LabelLimitReached, LabelNameTaken } from "@avazal/schema/mail";
import {
  CUSTOMERS_ID,
  FIXTURE_LABELS,
  INTROS_ID,
  INVESTORS,
  INVESTORS_ID,
  LIMIT_LABELS,
} from "@/components/dev/label-fixtures";
import { NEEDS_REPLY } from "@/components/dev/mail-fixtures-needs-reply";
import { labelEditorMode } from "@/labels/label-editor-mode";
import { labelSaveError } from "@/labels/label-save-error";
import { nextLabelColor } from "@/mail/label-colors";
import { MailRequestError } from "@/mail/mail-api";
import { withLabel, withThreadLabel } from "@/mail/thread-labels";

describe("labelEditorMode", () => {
  test("opens the create form under the limit", () => {
    expect(labelEditorMode("new", FIXTURE_LABELS)).toEqual({
      kind: "create",
    });
  });

  test("refuses the create form at the limit", () => {
    expect(labelEditorMode("new", LIMIT_LABELS)).toEqual({
      kind: "placeholder",
      reason: "limit",
    });
  });

  test("edits a known label", () => {
    expect(labelEditorMode(INVESTORS_ID, FIXTURE_LABELS)).toEqual({
      kind: "edit",
      label: INVESTORS,
    });
  });

  test("says when nothing exists yet", () => {
    expect(labelEditorMode(null, [])).toEqual({
      kind: "placeholder",
      reason: "empty",
    });
  });
});

describe("labelSaveError", () => {
  test("the limit error points at deleting a label", () => {
    expect(labelSaveError(new LabelLimitReached())).toEqual({
      message: "You have 10 labels. Delete one to add another.",
      onName: false,
    });
  });

  test("a taken name sits under the name field", () => {
    expect(labelSaveError(new LabelNameTaken())).toEqual({
      message: "You already have a label with this name. Choose another.",
      onName: true,
    });
  });

  test("an untagged conflict asks to retry", () => {
    expect(
      labelSaveError(new MailRequestError("/v1/mail/labels", 409))
    ).toEqual({
      message: "Couldn't save. Check your connection and try again.",
      onName: false,
    });
  });

  test("no error, no message", () => {
    expect(labelSaveError(null)).toBeNull();
  });
});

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

describe("nextLabelColor", () => {
  test("skips colors already in use", () => {
    expect(nextLabelColor(FIXTURE_LABELS)).toBe("blue");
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
