import type {
  Inline,
  RichText,
  RichTextBlock,
  TextStyle,
} from "@avazal/schema/chat/messages/rich-text";
import type { AppBlock } from "@/chat/app-content/app-content";

const INLINE =
  /`([^`\n]+)`|\*\*([^*\n]+)\*\*|__([^_\n]+)__|~~([^~\n]+)~~|\*([^*\n]+)\*|_([^_\n]+)_|\[([^\]\n]+)\]\(([^)\s]+)\)|<(https?:\/\/[^>\s]+)>/g;
const HEADING = /^#{1,6}\s+(.*)$/;
const FENCE = /^```\s*([\w+#-]*)\s*$/;
const RULE = /^(?:-{3,}|\*{3,}|_{3,})\s*$/;
const QUOTE = /^>\s?(.*)$/;
const LIST_ITEM = /^(\s*)(?:([-*+])|(\d{1,3})[.)])\s+(?:\[[ xX]\]\s+)?(.*)$/;
const INDENT_SPACES = 2;

const text = (value: string, style?: TextStyle): Inline =>
  style === undefined
    ? { _tag: "Text", text: value }
    : { _tag: "Text", text: value, style };

const STYLE_GROUPS: readonly [number, TextStyle][] = [
  [1, { code: true }],
  [2, { bold: true }],
  [3, { bold: true }],
  [4, { strike: true }],
  [5, { italic: true }],
  [6, { italic: true }],
];

const tokenInline = (match: RegExpExecArray): Inline => {
  for (const [group, style] of STYLE_GROUPS) {
    const value = match[group];
    if (value !== undefined) {
      return text(value, style);
    }
  }
  const label = match[7];
  const url = match[8] ?? match[9] ?? "";
  return label === undefined
    ? { _tag: "Link", url }
    : { _tag: "Link", url, text: label };
};

const markdownInlines = (source: string): readonly Inline[] => {
  const inlines: Inline[] = [];
  let at = 0;
  for (const match of source.matchAll(INLINE)) {
    if (match.index > at) {
      inlines.push(text(source.slice(at, match.index)));
    }
    inlines.push(tokenInline(match));
    at = match.index + match[0].length;
  }
  if (at < source.length) {
    inlines.push(text(source.slice(at)));
  }
  return inlines;
};

interface Builder {
  readonly blocks: AppBlock[];
  paragraph: string[];
  rich: RichTextBlock[];
}

const flushParagraph = (builder: Builder) => {
  if (builder.paragraph.length > 0) {
    builder.rich.push({
      _tag: "Section",
      inlines: markdownInlines(builder.paragraph.join("\n")),
    });
    builder.paragraph = [];
  }
};

const flushRich = (builder: Builder) => {
  flushParagraph(builder);
  if (builder.rich.length > 0) {
    const content: RichText = { blocks: builder.rich };
    builder.blocks.push({ kind: "rich", text: content });
    builder.rich = [];
  }
};

const pushListItem = (builder: Builder, match: RegExpExecArray) => {
  flushParagraph(builder);
  const [, lead = "", , digits, body = ""] = match;
  const indent = Math.floor(lead.length / INDENT_SPACES);
  const style = digits === undefined ? "bullet" : "ordered";
  const last = builder.rich.at(-1);
  const item = markdownInlines(body);
  if (last?._tag === "List" && last.indent === indent && last.style === style) {
    builder.rich[builder.rich.length - 1] = {
      ...last,
      items: [...last.items, item],
    };
    return;
  }
  const offset = digits === undefined ? 0 : Math.max(0, Number(digits) - 1);
  builder.rich.push({
    _tag: "List",
    style,
    indent,
    items: [item],
    ...(offset === 0 ? {} : { offset }),
  });
};

const pushLine = (builder: Builder, line: string) => {
  const heading = HEADING.exec(line);
  if (heading !== null) {
    flushRich(builder);
    builder.blocks.push({ kind: "heading", text: heading[1] ?? "" });
    return;
  }
  if (RULE.test(line)) {
    flushRich(builder);
    builder.blocks.push({ kind: "divider" });
    return;
  }
  const item = LIST_ITEM.exec(line);
  if (item !== null) {
    pushListItem(builder, item);
    return;
  }
  const quote = QUOTE.exec(line);
  if (quote !== null) {
    flushParagraph(builder);
    builder.rich.push({
      _tag: "Quote",
      inlines: markdownInlines(quote[1] ?? ""),
    });
    return;
  }
  if (line.trim() === "") {
    flushParagraph(builder);
    return;
  }
  builder.paragraph.push(line);
};

export const markdownBlocks = (source: string): readonly AppBlock[] => {
  const builder: Builder = { blocks: [], rich: [], paragraph: [] };
  let fence: { language: string; lines: string[] } | null = null;
  for (const line of source.split("\n")) {
    const opener = FENCE.exec(line);
    if (fence !== null) {
      if (opener === null) {
        fence.lines.push(line);
      } else {
        builder.rich.push({
          _tag: "Code",
          inlines: [{ _tag: "Text", text: fence.lines.join("\n") }],
          ...(fence.language === "" ? {} : { language: fence.language }),
        });
        fence = null;
      }
    } else if (opener === null) {
      pushLine(builder, line);
    } else {
      flushParagraph(builder);
      fence = { language: opener[1] ?? "", lines: [] };
    }
  }
  if (fence !== null) {
    builder.paragraph.push(["```", ...fence.lines].join("\n"));
  }
  flushRich(builder);
  return builder.blocks;
};
