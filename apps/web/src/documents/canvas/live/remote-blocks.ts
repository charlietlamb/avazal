import { canvasMarkdownBlocks } from "@avazal/slack/canvas/canvas-markdown-blocks";

const textsOf = (markdown: string) =>
  (canvasMarkdownBlocks(markdown) ?? []).map(({ text }) => text);

export const remotelyChanged = ({
  before,
  after,
  buffer,
}: {
  readonly before: string;
  readonly after: string;
  readonly buffer: string;
}): readonly string[] => {
  const known = new Set([...textsOf(before), ...textsOf(buffer)]);
  return textsOf(after).filter((text) => !known.has(text));
};

export const blockIndexes = (
  markdown: string,
  texts: readonly string[]
): readonly number[] => {
  const wanted = new Set(texts);
  return textsOf(markdown).flatMap((text, index) =>
    wanted.has(text) ? [index] : []
  );
};

export const blockCount = (markdown: string) => textsOf(markdown).length;
