import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import { Window } from "happy-dom";
import {
  type ComposerAction,
  type ComposerAttachment,
  type ComposerState,
  canSend,
  composerReducer,
  initialComposer,
  type UploadState,
  uploadedAttachment,
  uploadedFiles,
  uploadsFailed,
  uploadsInFlight,
  withPreview,
  withUpload,
} from "@/chat/composer/editor/composer-state";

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

const uploading = (id: string): ComposerAttachment => ({
  id,
  mimeType: "application/pdf",
  name: `${id}.pdf`,
  preview: { _tag: "None" },
  size: 1,
  source: new Blob(["x"]),
  state: { _tag: "Uploading", progress: 0 },
});

const failure = { _tag: "Failed", reason: "Too large" } as const;

const settle = (
  attachments: readonly ComposerAttachment[],
  ...uploads: readonly (readonly [string, UploadState])[]
) =>
  uploads.reduce(
    (current, [id, upload]) => withUpload(current, id, upload),
    attachments
  );

describe("composerReducer", () => {
  test("a new composer is empty and cannot send", () => {
    const state = initialComposer({ kind: "new" });
    expect(state.empty).toBe(true);
    expect(canSend(state, [])).toBe(false);
    expect(canSend(run(state, { type: "edited", empty: false }), [])).toBe(
      true
    );
  });

  test("a note can be saved empty to clear it", () => {
    expect(canSend(initialComposer({ kind: "note" }), [])).toBe(true);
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
    const state = initialComposer({ kind: "new" });
    const pending = settle(
      [uploading("a"), uploading("b"), uploading("c")],
      ["a", { _tag: "Uploaded", file }],
      ["b", failure]
    );
    expect([
      uploadsInFlight(pending),
      uploadsFailed(pending),
      canSend(state, pending),
    ]).toEqual([1, 1, false]);
    const settled = settle(pending, ["c", { _tag: "Uploaded", file }]).filter(
      (attachment) => attachment.id !== "b"
    );
    expect([uploadsInFlight(settled), canSend(state, settled)]).toEqual([
      0,
      true,
    ]);
  });

  test("attachments must all upload before sending", () => {
    const state = initialComposer({ kind: "new" });
    expect(canSend(state, [uploading("a"), uploading("b")])).toBe(false);
    const failed = settle(
      [uploading("a"), uploading("b")],
      ["a", { _tag: "Uploaded", file }],
      ["b", failure]
    );
    expect(failed.map((attachment) => attachment.state)).toEqual([
      { _tag: "Uploaded", file },
      failure,
    ]);
    expect(canSend(state, failed)).toBe(false);
    const ready = failed.filter((attachment) => attachment.id !== "b");
    expect(canSend(state, ready)).toBe(true);
    expect(uploadedFiles(ready)).toEqual([file]);
  });

  test("a decoded preview lands on its own attachment only", () => {
    const image = {
      _tag: "Image",
      url: "blob:a",
      width: 4,
      height: 3,
    } as const;
    expect(
      withPreview([uploading("a"), uploading("b")], "a", image).map(
        (attachment) => attachment.preview
      )
    ).toEqual([image, { _tag: "None" }]);
  });

  test("a restored draft file is ready to send without its original blob", () => {
    const restored = [uploadedAttachment(file)];
    expect(restored).toEqual([
      {
        id: "F1",
        mimeType: file.mimeType,
        name: "plan.pdf",
        preview: { _tag: "None" },
        size: 10,
        source: null,
        state: { _tag: "Uploaded", file },
      },
    ]);
    expect(canSend(initialComposer({ kind: "new" }), restored)).toBe(true);
    expect(uploadedFiles(restored)).toEqual([file]);
  });

  test("sending clears content but keeps focus and mode", () => {
    const state = run(
      initialComposer({ kind: "thread", rootId, alsoSend: false }),
      { type: "focused", focused: true },
      { type: "alsoSendToggled" },
      { type: "edited", empty: false },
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
