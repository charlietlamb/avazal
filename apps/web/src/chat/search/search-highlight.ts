import type { Inline, RichText } from "@avazal/schema/chat/messages/rich-text";

export interface TextSegment {
  readonly hit: boolean;
  readonly text: string;
}

const WORD_CHAR = /[\p{L}\p{N}]/u;
const QUOTES = /^["'“”]+|["'“”]+$/g;
const WHITESPACE = /\s+/;

export const queryTerms = (query: string): readonly string[] =>
  [
    ...new Set(
      query
        .toLowerCase()
        .split(WHITESPACE)
        .map((term) => term.replace(QUOTES, ""))
        .filter((term) => term !== "")
    ),
  ].toSorted((left, right) => right.length - left.length);

const startsWord = (text: string, index: number) =>
  index === 0 || !WORD_CHAR.test(text.charAt(index - 1));

const termAt = (text: string, index: number, terms: readonly string[]) =>
  startsWord(text, index)
    ? terms.find(
        (term) => text.slice(index, index + term.length).toLowerCase() === term
      )
    : undefined;

export const highlightSegments = (
  text: string,
  terms: readonly string[]
): readonly TextSegment[] => {
  const segments: TextSegment[] = [];
  let plainFrom = 0;
  let index = 0;
  while (index < text.length) {
    const term = termAt(text, index, terms);
    if (term === undefined) {
      index += 1;
    } else {
      if (index > plainFrom) {
        segments.push({ text: text.slice(plainFrom, index), hit: false });
      }
      segments.push({
        text: text.slice(index, index + term.length),
        hit: true,
      });
      index += term.length;
      plainFrom = index;
    }
  }
  if (plainFrom < text.length) {
    segments.push({ text: text.slice(plainFrom), hit: false });
  }
  return segments;
};

const SPACE: Inline = { _tag: "Text", text: " " };

const blockLines = (block: RichText["blocks"][number]) =>
  block._tag === "List" ? block.items : [block.inlines];

export const searchInlines = (content: RichText): readonly Inline[] =>
  content.blocks
    .flatMap(blockLines)
    .flatMap((line, index) => (index === 0 ? line : [SPACE, ...line]));
