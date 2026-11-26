import { expect, test } from "bun:test";
import {
  attentionCopy,
  shouldAlert,
} from "@/lib/desktop/use-desktop-attention";

const ALERT = { before: 1, enabled: true, focused: false, needsReply: 2 };

test("notification copy counts new emails", () => {
  expect(attentionCopy(1)).toBe("A new email needs a reply");
  expect(attentionCopy(3)).toBe("3 new emails need a reply");
});

test("a mail alert needs the mail desktop setting on", () => {
  expect(shouldAlert(ALERT)).toBe(true);
  expect(shouldAlert({ ...ALERT, enabled: false })).toBe(false);
  expect(shouldAlert({ ...ALERT, focused: true })).toBe(false);
  expect(shouldAlert({ ...ALERT, needsReply: 1 })).toBe(false);
  expect(shouldAlert({ ...ALERT, before: undefined })).toBe(false);
});
