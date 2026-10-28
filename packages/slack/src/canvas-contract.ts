import { Schema } from "effect";

export const CanvasSnapshot = Schema.Struct({
  title: Schema.String,
  markdown: Schema.String,
});
export type CanvasSnapshot = typeof CanvasSnapshot.Type;

export const CanvasStep = Schema.Union(
  Schema.TaggedStruct("Rename", { title: Schema.String }),
  Schema.TaggedStruct("ReplaceSection", {
    sectionId: Schema.NonEmptyString,
    markdown: Schema.NonEmptyString,
  }),
  Schema.TaggedStruct("Append", { markdown: Schema.NonEmptyString })
);
export type CanvasStep = typeof CanvasStep.Type;

export const CanvasPlan = Schema.Union(
  Schema.TaggedStruct("Unchanged", { remote: CanvasSnapshot }),
  Schema.TaggedStruct("Conflict", { remote: CanvasSnapshot }),
  Schema.TaggedStruct("Unsupported", { reason: Schema.String }),
  Schema.TaggedStruct("Ready", {
    remote: CanvasSnapshot,
    steps: Schema.Array(CanvasStep),
  })
);
export type CanvasPlan = typeof CanvasPlan.Type;

export const sameCanvas = (left: CanvasSnapshot, right: CanvasSnapshot) =>
  left.title === right.title && left.markdown === right.markdown;

const UNSUPPORTED = /[<>]|```|~~~|\r/;
const BLOCKS = /\n\n+/;

export const changedCanvasBlocks = (base: string, local: string) => {
  if (UNSUPPORTED.test(base) || UNSUPPORTED.test(local)) {
    return;
  }
  const before = base.split(BLOCKS);
  const after = local.split(BLOCKS);
  if (
    before.length !== after.length ||
    before.join("\n\n") !== base ||
    after.join("\n\n") !== local
  ) {
    return;
  }
  const changes: { readonly text: string; readonly replacement: string }[] = [];
  for (const [index, text] of before.entries()) {
    const replacement = after[index];
    if (replacement === text) {
      continue;
    }
    if (!text.trim() || replacement === undefined || !replacement.trim()) {
      return;
    }
    changes.push({ text, replacement });
  }
  return changes;
};
