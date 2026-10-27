import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat-ids";
import { Window } from "happy-dom";
import {
  type ComposerAction,
  type ComposerState,
  canSend,
  composerReducer,
  initialComposer,
  uploadedFiles,
  uploadsInFlight,
} from "@/chat/composer/composer-state";

const node = new Window().document.createTextNode("hey @ma") as unknown as Text;
const rootId = ExternalId.make("1729500000.000100");
const file = {
  fileId: ExternalId.make("F1"),
  name: "plan.pdf",
  mimeType: "application/pdf",
  size: 10,
};

const run = (state: ComposerState, ...actions: readonly ComposerAction[]) =>
  actions.reduce(composerReducer, state);

const mention = (query: string): ComposerAction => ({
  type: "autocomplete",
  match: { trigger: "@", query, range: { node, start: 4, end: 7 } },
});

const attach = (id: string): ComposerAction => ({
  type: "attached",
  attachments: [
    {
      id,
      file: new Blob(["x"]),
      name: `${id}.pdf`,
      size: 1,
      state: { _tag: "Uploading", progress: 0 },
    },
  ],
});

describe("composerReducer", () => {
  test("a new composer is empty and cannot send", () => {
    const state = initialComposer({ kind: "new" });
    expect(state.empty).toBe(true);
    expect(canSend(state)).toBe(false);
    expect(canSend(run(state, { type: "edited", empty: false }))).toBe(true);
  });

  test("the highlight wraps and survives a query refinement", () => {
    const state = run(initialComposer({ kind: "new" }), mention("m"), {
      type: "highlightMoved",
      by: -1,
      count: 3,
    });
    expect(state.autocomplete?.highlighted).toBe(2);
    expect(run(state, mention("m")).autocomplete?.highlighted).toBe(2);
    expect(run(state, mention("ma")).autocomplete?.highlighted).toBe(0);
    expect(
      run(state, { type: "highlightMoved", by: 1, count: 3 }).autocomplete
        ?.highlighted
    ).toBe(0);
  });

  test("escape closes the autocomplete, then menus", () => {
    const pressEscape = { type: "escaped" } as const;
    const typing = run(
      initialComposer({ kind: "new" }),
      { type: "menu", menu: "plus" },
      mention("")
    );
    expect([typing.menu, typing.autocomplete?.query]).toEqual(["none", ""]);
    expect(run(typing, pressEscape).autocomplete).toBeNull();
    const menu = run(typing, pressEscape, { type: "menu", menu: "schedule" });
    expect(run(menu, pressEscape).menu).toBe("none");
    expect(run(menu, pressEscape, pressEscape)).toEqual(run(menu, pressEscape));
  });

  test("send waits for every upload still in flight, not for failed ones", () => {
    const uploading = run(
      initialComposer({ kind: "new" }),
      attach("a"),
      attach("b"),
      attach("c"),
      { type: "upload", id: "a", upload: { _tag: "Uploaded", file } },
      {
        type: "upload",
        id: "b",
        upload: { _tag: "Failed", reason: "Too large" },
      }
    );
    expect([uploadsInFlight(uploading), canSend(uploading)]).toEqual([
      1,
      false,
    ]);
    const settled = run(
      uploading,
      { type: "upload", id: "c", upload: { _tag: "Uploaded", file } },
      { type: "detached", id: "b" }
    );
    expect([uploadsInFlight(settled), canSend(settled)]).toEqual([0, true]);
  });

  test("attachments must all upload before sending", () => {
    const state = run(
      initialComposer({ kind: "new" }),
      attach("a"),
      attach("b")
    );
    expect(canSend(state)).toBe(false);
    const failed = run(
      state,
      { type: "upload", id: "a", upload: { _tag: "Uploaded", file } },
      {
        type: "upload",
        id: "b",
        upload: { _tag: "Failed", reason: "Too large" },
      }
    );
    expect(failed.attachments.map((attachment) => attachment.state)).toEqual([
      { _tag: "Uploaded", file },
      { _tag: "Failed", reason: "Too large" },
    ]);
    expect(canSend(failed)).toBe(false);
    expect(
      run(failed, {
        type: "upload",
        id: "b",
        upload: { _tag: "Uploading", progress: 0 },
      }).attachments[1]?.state
    ).toEqual({ _tag: "Uploading", progress: 0 });
    const ready = run(failed, { type: "detached", id: "b" });
    expect(canSend(ready)).toBe(true);
    expect(uploadedFiles(ready)).toEqual([file]);
  });

  test("sending clears content and attachments but keeps focus and mode", () => {
    const state = run(
      initialComposer({ kind: "thread", rootId, alsoSend: false }),
      { type: "focused", focused: true },
      { type: "alsoSendToggled" },
      { type: "edited", empty: false },
      attach("a"),
      { type: "sent" }
    );
    expect(state).toEqual(
      initialComposer(
        { kind: "thread", rootId, alsoSend: false },
        { focused: true }
      )
    );
  });

  test("an edit starts with content", () => {
    const state = initialComposer({
      kind: "edit",
      messageId: rootId,
      initial: { blocks: [] },
    });
    expect(state.empty).toBe(false);
    expect(run(state, { type: "alsoSendToggled" })).toBe(state);
  });
});
