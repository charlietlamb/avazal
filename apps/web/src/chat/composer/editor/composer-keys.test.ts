import { describe, expect, test } from "bun:test";
import {
  type ComposerKey,
  composerKey,
  type KeyContext,
  type KeyIntent,
} from "@/chat/composer/editor/composer-keys";

const press = (key: string, extra: Partial<ComposerKey> = {}): ComposerKey => ({
  key,
  code: key.length === 1 ? `Key${key.toUpperCase()}` : key,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  ...extra,
});

const CONTEXT: KeyContext = {
  agent: "off",
  blank: false,
  cancellable: false,
  attachable: true,
  mac: true,
  inList: false,
  itemStart: false,
  open: false,
  suggesting: false,
  withEditLast: true,
};

describe("composerKey", () => {
  test.each<[ComposerKey, Partial<KeyContext>, KeyIntent | null]>([
    [press("Enter"), {}, { kind: "send" }],
    [press("Enter", { metaKey: true }), {}, { kind: "send" }],
    [press("Enter", { shiftKey: true }), {}, { kind: "newline" }],
    [
      press("Backspace"),
      { inList: true, itemStart: true },
      { kind: "format", command: "outdent" },
    ],
    [press("Backspace"), { inList: true }, null],
    [
      press("Enter", { metaKey: true, shiftKey: true }),
      {},
      { kind: "snippet" },
    ],
    [press("Enter"), { suggesting: true }, { kind: "choose" }],
    [press("Tab"), { suggesting: true }, { kind: "choose" }],
    [press("ArrowDown"), { suggesting: true }, { kind: "move", by: 1 }],
    [press("ArrowUp"), { suggesting: true }, { kind: "move", by: -1 }],
    [press("ArrowUp"), { blank: true }, { kind: "editLast" }],
    [press("ArrowUp"), { blank: false }, null],
    [press("ArrowUp"), { blank: true, withEditLast: false }, null],
    [press("Escape"), {}, { kind: "escape" }],
    [press("Escape"), { cancellable: true }, { kind: "cancel" }],
    [press("Escape"), { cancellable: true, open: true }, { kind: "escape" }],
    [press("i", { metaKey: true }), {}, { kind: "format", command: "italic" }],
    [
      press("i", { ctrlKey: true }),
      { mac: false },
      { kind: "format", command: "italic" },
    ],
    [press("b", { metaKey: true }), {}, null],
    [press("u", { metaKey: true }), {}, { kind: "upload" }],
    [press("u", { metaKey: true }), { attachable: false }, null],
    [press("x"), {}, null],
    [press("Tab"), {}, null],
    [press("Tab"), { inList: true }, { kind: "format", command: "indent" }],
    [
      press("Tab", { shiftKey: true }),
      { inList: true },
      { kind: "format", command: "outdent" },
    ],
    [
      press("Tab"),
      { inList: true, agent: "message" },
      { kind: "format", command: "indent" },
    ],
    [
      press("Tab"),
      { inList: true, agent: "message", suggesting: true },
      { kind: "choose" },
    ],
    [press("Tab", { ctrlKey: true }), { inList: true }, null],
    [press("Tab", { altKey: true }), { inList: true }, null],
    [press("Tab", { metaKey: true }), { inList: true }, null],
    [press("Tab"), { inList: true, agent: "agent" }, { kind: "mode" }],
    [press("Tab"), { agent: "message" }, { kind: "mode" }],
    [press("Tab"), { agent: "agent" }, { kind: "mode" }],
    [press("Tab"), { agent: "message", suggesting: true }, { kind: "choose" }],
    [press("Tab", { ctrlKey: true }), { agent: "message" }, null],
    [press("Tab", { shiftKey: true }), { agent: "message" }, null],
    [
      press("Tab", { shiftKey: true }),
      { agent: "agent" },
      { kind: "agent", by: 1 },
    ],
    [
      press("Tab", { shiftKey: true }),
      { agent: "picking" },
      { kind: "agent", by: 1 },
    ],
    [press("ArrowDown"), { agent: "picking" }, { kind: "agent", by: 1 }],
    [press("ArrowUp"), { agent: "picking" }, { kind: "agent", by: -1 }],
    [press("Enter"), { agent: "picking" }, { kind: "pick" }],
    [press("Escape"), { agent: "picking" }, { kind: "pick" }],
    [
      press("ArrowRight"),
      { agent: "picking" },
      { kind: "targets", open: true },
    ],
    [
      press("ArrowLeft"),
      { agent: "targets" },
      { kind: "targets", open: false },
    ],
    [press("ArrowDown"), { agent: "targets" }, { kind: "agent", by: 1 }],
    [press("Enter"), { agent: "targets" }, { kind: "pick" }],
    [press("Enter"), { agent: "agent" }, { kind: "send" }],
    [press("Escape"), { agent: "agent" }, { kind: "mode" }],
    [press("Escape"), { agent: "agent", open: true }, { kind: "escape" }],
    [press("Escape"), { agent: "message" }, { kind: "escape" }],
  ])("%o in %o is %o", (event, context, expected) => {
    expect(composerKey(event, { ...CONTEXT, ...context })).toEqual(expected);
  });
});
