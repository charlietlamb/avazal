import { describe, expect, test } from "bun:test";
import { ComposeDraftId } from "@avazal/schema/mail/ai";
import {
  INITIAL_UI,
  type MailUiAction,
  reduceUi,
} from "@/mail/state/mail-ui-state";

const run = (...actions: MailUiAction[]) =>
  actions.reduce(reduceUi, INITIAL_UI);

describe("reduceUi", () => {
  test("toggling an overlay opens it, toggling it again closes it", () => {
    expect([
      run({ type: "toggleOverlay", overlay: "accounts" }).overlay,
      run(
        { type: "toggleOverlay", overlay: "accounts" },
        { type: "toggleOverlay", overlay: "account" }
      ).overlay,
      run(
        { type: "toggleOverlay", overlay: "account" },
        { type: "toggleOverlay", overlay: "account" }
      ).overlay,
    ]).toEqual(["accounts", "account", "none"]);
  });

  test("a created compose is adopted until the next compose starts", () => {
    const id = ComposeDraftId.make("mcmp_1");
    expect([
      run({ type: "composeStarted" }, { type: "composeCreated", id }).compose,
      run(
        { type: "composeStarted" },
        { type: "composeCreated", id },
        { type: "composeStarted" }
      ).compose,
    ]).toEqual([
      { adopted: id, count: 1, prefill: null },
      { adopted: null, count: 2, prefill: null },
    ]);
  });

  test("a sent compose gives up its adoption so undo reopens the saved draft", () => {
    const id = ComposeDraftId.make("mcmp_1");
    expect(
      run(
        { type: "composeStarted" },
        { type: "composeCreated", id },
        { type: "composeClosed" }
      ).compose
    ).toEqual({ adopted: null, count: 1, prefill: null });
  });
});
