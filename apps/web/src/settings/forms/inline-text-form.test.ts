import { expect, test } from "bun:test";
import { inlineNote } from "@/settings/forms/use-inline-text-form";

test("a failed save stays visible while the edit is still unsaved", () => {
  expect(
    inlineNote({ dirty: true, invalid: undefined, saveState: "failed" })
  ).toEqual({ problem: true, text: "Couldn't save. Try again." });
});

test("an empty value explains itself before any save", () => {
  expect(
    inlineNote({ dirty: true, invalid: "Can't be empty", saveState: "idle" })
  ).toEqual({ problem: true, text: "Can't be empty" });
});

test("saved shows only until the next edit", () => {
  expect(
    inlineNote({ dirty: false, invalid: undefined, saveState: "saved" })
  ).toEqual({ problem: false, text: "Saved" });
  expect(
    inlineNote({ dirty: true, invalid: undefined, saveState: "saved" })
  ).toEqual({ problem: false, text: null });
});
