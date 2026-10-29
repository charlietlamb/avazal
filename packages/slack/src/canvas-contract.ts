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
  Schema.TaggedStruct("ReplaceDocument", { markdown: Schema.String }),
  Schema.TaggedStruct("Append", { markdown: Schema.NonEmptyString })
);
export type CanvasStep = typeof CanvasStep.Type;

export const CanvasWriteRequest = Schema.Struct({
  base: CanvasSnapshot,
  local: CanvasSnapshot,
  bodyWrite: Schema.optional(Schema.Literal("append-only", "replace-document")),
});
export type CanvasWriteRequest = typeof CanvasWriteRequest.Type;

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

export const canvasBody = (content: string, title: string) => {
  const heading = `# ${title}\n\n`;
  return content.startsWith(heading)
    ? content.slice(heading.length)
    : undefined;
};

export const sameCanvas = (left: CanvasSnapshot, right: CanvasSnapshot) =>
  left.title === right.title && left.markdown === right.markdown;

const UNSUPPORTED = /[<>]|```|~~~|\r|!\[/;
const MAX_CONTENT = 1_048_576;
const supported = (markdown: string) =>
  markdown.length <= MAX_CONTENT && !UNSUPPORTED.test(markdown);

const NON_PROSE_ENDING = /[\n\t \\]$/;
const INDENTED_CODE = /^(?: {4}|\t)/m;

export const verifiesCanvas = (
  remote: CanvasSnapshot,
  expected: CanvasSnapshot
) => {
  if (sameCanvas(remote, expected)) {
    return true;
  }
  const body = expected.markdown.slice(0, -1);
  return (
    remote.title === expected.title &&
    expected.markdown.endsWith("\n") &&
    body.length > 0 &&
    supported(body) &&
    !INDENTED_CODE.test(body) &&
    !NON_PROSE_ENDING.test(body) &&
    remote.markdown === body
  );
};

export const canvasBodyStep = ({
  base,
  local,
  bodyWrite = "append-only",
}: CanvasWriteRequest): CanvasStep | undefined => {
  if (bodyWrite === "replace-document") {
    return supported(base.markdown) && supported(local.markdown)
      ? { _tag: "ReplaceDocument", markdown: local.markdown }
      : undefined;
  }
  const prefix = `${base.markdown}\n\n`;
  const appended = local.markdown.slice(prefix.length);
  return base.markdown.length > 0 &&
    local.markdown.startsWith(prefix) &&
    appended.trim().length > 0 &&
    supported(appended)
    ? { _tag: "Append", markdown: appended }
    : undefined;
};
