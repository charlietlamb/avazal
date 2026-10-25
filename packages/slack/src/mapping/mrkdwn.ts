import type { RichText, RichTextBlock } from "@avazal/schema/chat-rich-text";
import { decodeEntities } from "./mrkdwn-angle";
import { mrkdwnInlines } from "./mrkdwn-inline";
import { type CodeInline, text } from "./rich-text-inline";

const FENCE = /```([\s\S]*?)```/g;
const QUOTE = /^(?:>|&gt;) ?/;
const EDGE_NEWLINES = /^\n+|\n+$/g;
const FENCE_EDGE = /^\n|\n$/g;
const ANGLE = /(<[^<>]+>)/;

interface LineGroup {
  readonly lines: readonly string[];
  readonly quote: boolean;
}

const groupLines = (source: string): readonly LineGroup[] =>
  source.split("\n").reduce<LineGroup[]>((groups, line) => {
    const quote = QUOTE.test(line);
    const content = line.replace(QUOTE, "");
    const last = groups.at(-1);
    if (last?.quote === quote) {
      groups[groups.length - 1] = { quote, lines: [...last.lines, content] };
    } else {
      groups.push({ quote, lines: [content] });
    }
    return groups;
  }, []);

const lineBlocks = (source: string): readonly RichTextBlock[] =>
  groupLines(source).flatMap((group): readonly RichTextBlock[] => {
    const joined = group.lines.join("\n").replace(EDGE_NEWLINES, "");
    if (joined === "") {
      return [];
    }
    const inlines = mrkdwnInlines(joined);
    return group.quote
      ? [{ _tag: "Quote", inlines }]
      : [{ _tag: "Section", inlines }];
  });

const fencePart = (part: string): CodeInline | null => {
  if (!ANGLE.test(part)) {
    return part === "" ? null : text(decodeEntities(part));
  }
  const [inline] = mrkdwnInlines(part);
  return inline?._tag === "Link" ? inline : text(decodeEntities(part));
};

const codeBlock = (body: string): readonly RichTextBlock[] => {
  const inlines = body
    .replace(FENCE_EDGE, "")
    .split(ANGLE)
    .flatMap((part) => fencePart(part) ?? []);
  return inlines.length === 0 ? [] : [{ _tag: "Code", inlines }];
};

export const mrkdwnToRichText = (source: string): RichText => {
  const blocks: RichTextBlock[] = [];
  let at = 0;
  for (const match of source.matchAll(FENCE)) {
    blocks.push(...lineBlocks(source.slice(at, match.index)));
    blocks.push(...codeBlock(match[1] ?? ""));
    at = match.index + match[0].length;
  }
  blocks.push(...lineBlocks(source.slice(at)));
  return { blocks };
};

export const plainToRichText = (source: string): RichText => {
  const value = decodeEntities(source);
  return value === ""
    ? { blocks: [] }
    : { blocks: [{ _tag: "Section", inlines: [text(value)] }] };
};
