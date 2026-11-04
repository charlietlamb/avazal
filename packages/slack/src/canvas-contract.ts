import { Schema } from "effect";
import {
  type CanvasWriteOptions,
  canvasReadIssue,
  canvasStructure,
  canvasWriteIssue,
  slackEditMarkdown,
} from "./canvas-profile";

export const CanvasSnapshot = Schema.Struct({
  title: Schema.String,
  markdown: Schema.String,
});
export type CanvasSnapshot = typeof CanvasSnapshot.Type;

const BlockId = Schema.NonEmptyString;
export const CanvasStep = Schema.Union(
  Schema.TaggedStruct("Rename", { title: Schema.String }),
  Schema.TaggedStruct("ReplaceDocument", { markdown: Schema.String }),
  Schema.TaggedStruct("Append", { markdown: Schema.NonEmptyString }),
  Schema.TaggedStruct("ReplaceBlock", { id: BlockId, markdown: Schema.String }),
  Schema.TaggedStruct("InsertAfter", { id: BlockId, markdown: Schema.String }),
  Schema.TaggedStruct("InsertBefore", { id: BlockId, markdown: Schema.String }),
  Schema.TaggedStruct("InsertAtStart", { markdown: Schema.String }),
  Schema.TaggedStruct("DeleteBlock", { id: BlockId })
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
    expected: Schema.optional(CanvasSnapshot),
    alternative: Schema.optional(CanvasSnapshot),
    overwritten: Schema.optional(Schema.Boolean),
  })
);
export type CanvasPlan = typeof CanvasPlan.Type;

const EXPORT_HEADING = /^# ([^\n]*)\n\n/;

export interface CanvasExport {
  readonly heading: string;
  readonly markdown: string;
}

export const canvasExport = (content: string): CanvasExport | undefined => {
  const heading = EXPORT_HEADING.exec(content);
  return heading === null
    ? undefined
    : {
        heading: heading[1] ?? "",
        markdown: content.slice(heading[0].length),
      };
};

export const sameCanvas = (left: CanvasSnapshot, right: CanvasSnapshot) =>
  left.title === right.title && left.markdown === right.markdown;

export const verifiesCanvas = (
  remote: CanvasSnapshot,
  expected: CanvasSnapshot
) => {
  if (sameCanvas(remote, expected)) {
    return true;
  }
  if (
    remote.title !== expected.title ||
    canvasReadIssue(remote.markdown) !== undefined ||
    canvasReadIssue(expected.markdown) !== undefined
  ) {
    return false;
  }
  const structure = canvasStructure(remote.markdown);
  return (
    structure !== undefined && structure === canvasStructure(expected.markdown)
  );
};

export type CanvasBodyStep =
  | { readonly _tag: "Step"; readonly step: CanvasStep }
  | { readonly _tag: "Refused"; readonly reason: string };

const NEEDS_REPLACEMENT =
  "This edit needs explicit whole-document replacement or editing in Slack. Your draft is preserved.";

const refused = (reason: string): CanvasBodyStep => ({
  _tag: "Refused",
  reason: `${reason}. Your draft is preserved.`,
});

const ready = (step: CanvasStep): CanvasBodyStep => ({ _tag: "Step", step });

export const canvasBodyStep = (
  { base, local, bodyWrite = "append-only" }: CanvasWriteRequest,
  options: CanvasWriteOptions
): CanvasBodyStep => {
  if (bodyWrite === "replace-document") {
    const issue =
      canvasWriteIssue(base.markdown, options) ??
      canvasWriteIssue(local.markdown, options);
    return issue === undefined
      ? ready({
          _tag: "ReplaceDocument",
          markdown: slackEditMarkdown(local.markdown),
        })
      : refused(issue);
  }
  const prefix = `${base.markdown}\n\n`;
  const appended = local.markdown.slice(prefix.length);
  if (
    base.markdown.length === 0 ||
    !local.markdown.startsWith(prefix) ||
    appended.trim().length === 0
  ) {
    return { _tag: "Refused", reason: NEEDS_REPLACEMENT };
  }
  const issue = canvasWriteIssue(appended, options);
  return issue === undefined
    ? ready({ _tag: "Append", markdown: slackEditMarkdown(appended) })
    : refused(issue);
};
