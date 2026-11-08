import { describe, expect, test } from "bun:test";
import {
  LabelLimitReached,
  LabelNameTaken,
} from "@avazal/schema/mail/api/labels";
import {
  FIXTURE_LABELS,
  INVESTORS,
  INVESTORS_ID,
  LIMIT_LABELS,
} from "@/components/dev/settings/label-fixtures";
import { labelEditorMode } from "@/labels/label-editor-mode";
import { labelSaveError } from "@/labels/label-save-error";
import { ApiError } from "@/lib/network/api";

describe("labelEditorMode", () => {
  test("opens the create form under the limit", () => {
    expect(labelEditorMode("new", FIXTURE_LABELS)).toEqual({
      kind: "create",
    });
  });

  test("refuses the create form at the limit", () => {
    expect(labelEditorMode("new", LIMIT_LABELS)).toEqual({ kind: "idle" });
  });

  test("edits a known label", () => {
    expect(labelEditorMode(INVESTORS_ID, FIXTURE_LABELS)).toEqual({
      kind: "edit",
      label: INVESTORS,
    });
  });

  test("ignores a label that no longer exists", () => {
    expect(labelEditorMode(INVESTORS_ID, FIXTURE_LABELS.slice(1))).toEqual({
      kind: "idle",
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
    expect(labelSaveError(new ApiError("/v1/mail/labels", 409))).toEqual({
      message: "Couldn't save. Check your connection and try again.",
      onName: false,
    });
  });

  test("no error, no message", () => {
    expect(labelSaveError(null)).toBeNull();
  });
});
