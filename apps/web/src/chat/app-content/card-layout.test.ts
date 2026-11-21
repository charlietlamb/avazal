import { describe, expect, test } from "bun:test";
import type { AppBlock } from "@/chat/app-content/app-content";
import { cardLayout } from "@/chat/app-content/card-layout";

const block = (kind: AppBlock["kind"]) => ({ kind }) as AppBlock;

const shape = (blocks: readonly AppBlock[]) => {
  const layout = cardLayout(blocks);
  return layout === null
    ? null
    : {
        sections: layout.sections.map((section) => [
          section.start,
          section.blocks.map((entry) => entry.kind),
        ]),
        footer: [layout.footer.start, layout.footer.blocks.length],
      };
};

describe("cardLayout", () => {
  test("blocks without fields or buttons are not a card", () => {
    expect(shape([block("text"), block("context")])).toBeNull();
  });

  test("consecutive button rows share one section", () => {
    expect(shape([block("text"), block("actions"), block("actions")])).toEqual({
      sections: [
        [0, ["text"]],
        [1, ["actions", "actions"]],
      ],
      footer: [3, 0],
    });
  });

  test("buttons get their own section and trailing context sits below", () => {
    expect(
      shape([
        block("text"),
        block("fields"),
        block("context"),
        block("text"),
        block("actions"),
        block("context"),
        block("context"),
      ])
    ).toEqual({
      sections: [
        [0, ["text", "fields", "context", "text"]],
        [4, ["actions"]],
      ],
      footer: [5, 2],
    });
  });

  test("dividers break sections and are not drawn inside the card", () => {
    expect(
      shape([
        block("divider"),
        block("context"),
        block("text"),
        block("divider"),
        block("text"),
        block("actions"),
      ])
    ).toEqual({
      sections: [
        [1, ["context", "text"]],
        [4, ["text"]],
        [5, ["actions"]],
      ],
      footer: [6, 0],
    });
  });
});

test("fields or buttons nested in a container still form a card", () => {
  const container = {
    ...block("container"),
    blocks: [block("text"), block("actions")],
  } as AppBlock;
  expect(shape([block("text"), container])).toEqual({
    sections: [[0, ["text", "container"]]],
    footer: [2, 0],
  });
});
