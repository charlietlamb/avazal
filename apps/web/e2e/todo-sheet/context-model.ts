export type Style = "bold" | "italic" | "strike" | "code";

export type Piece =
  | { readonly _tag: "Text"; readonly text: string; readonly style?: Style }
  | { readonly _tag: "Link"; readonly url: string }
  | { readonly _tag: "MemberMention"; readonly memberId: string };

type LineKind = "para" | "bullet" | "ordered";

export interface Line {
  fresh?: boolean;
  indent: number;
  kind: LineKind;
  pieces: Piece[];
}

export interface OutlineLine {
  readonly indent: number;
  readonly kind: LineKind;
  readonly text: string;
}

type Inline =
  | {
      readonly _tag: "Text";
      readonly text: string;
      readonly style?: Partial<Record<Style, true>>;
    }
  | { readonly _tag: "Link"; readonly url: string }
  | { readonly _tag: "MemberMention"; readonly memberId: string };

type Block =
  | { readonly _tag: "Section"; readonly inlines: Inline[] }
  | {
      readonly _tag: "List";
      readonly style: "bullet" | "ordered";
      readonly indent: number;
      readonly items: Inline[][];
      readonly offset?: number;
    };

export interface Rich {
  readonly blocks: Block[];
}

export const MAX_INDENT = 8;

export const MEMBERS: Readonly<Record<string, string>> = {
  U0CHARLIE: "Charlie Lamb",
  U0TANVIR5: "Tanvir",
  U0OWEN6: "Owen",
};

const pieceText = (piece: Piece) => {
  switch (piece._tag) {
    case "Text":
      return piece.text;
    case "Link":
      return piece.url;
    default:
      return `@${MEMBERS[piece.memberId] ?? ""}`;
  }
};

export const lineText = (line: Line) => line.pieces.map(pieceText).join("");

const toInline = (piece: Piece): Inline => {
  if (piece._tag !== "Text") {
    return piece;
  }
  return piece.style === undefined
    ? { _tag: "Text", text: piece.text }
    : { _tag: "Text", text: piece.text, style: { [piece.style]: true } };
};

const toPieces = (inlines: readonly Inline[]): Piece[][] =>
  inlines.reduce<Piece[][]>(
    (lines, inline) => {
      if (inline._tag !== "Text") {
        lines.at(-1)?.push(inline);
        return lines;
      }
      const style = Object.keys(inline.style ?? {})[0] as Style | undefined;
      inline.text.split("\n").forEach((text, index) => {
        if (index > 0) {
          lines.push([]);
        }
        if (text !== "") {
          lines
            .at(-1)
            ?.push({ _tag: "Text", text, ...(style ? { style } : {}) });
        }
      });
      return lines;
    },
    [[]]
  );

export const fromRich = (rich: Rich | null): Line[] => {
  const lines =
    rich?.blocks.flatMap((block): Line[] =>
      block._tag === "Section"
        ? toPieces(block.inlines).map((pieces) => ({
            kind: "para",
            indent: 0,
            pieces,
          }))
        : block.items.map((item) => ({
            kind: block.style,
            indent: block.indent,
            pieces: toPieces(item).flat(),
          }))
    ) ?? [];
  return lines.length === 0 ? [{ kind: "para", indent: 0, pieces: [] }] : lines;
};

const sameStyle = (left: Inline, right: Inline) =>
  JSON.stringify(left._tag === "Text" ? (left.style ?? {}) : null) ===
  JSON.stringify(right._tag === "Text" ? (right.style ?? {}) : null);

const merge = (inlines: readonly Inline[]): Inline[] =>
  inlines.reduce<Inline[]>((out, inline) => {
    const previous = out.at(-1);
    if (
      inline._tag === "Text" &&
      previous?._tag === "Text" &&
      sameStyle(previous, inline)
    ) {
      out[out.length - 1] = { ...previous, text: previous.text + inline.text };
    } else if (!(inline._tag === "Text" && inline.text === "")) {
      out.push(inline);
    }
    return out;
  }, []);

const blank = (line: Line) => lineText(line).trim() === "";

const section = (lines: readonly Line[]): Block | null => {
  const first = lines.findIndex((line) => !blank(line));
  if (first === -1) {
    return null;
  }
  const last = lines.findLastIndex((line) => !blank(line));
  const kept = lines.slice(first, last + 1);
  return {
    _tag: "Section",
    inlines: merge(
      kept.flatMap((line, index) => [
        ...(index === 0 ? [] : [{ _tag: "Text" as const, text: "\n" }]),
        ...line.pieces.map(toInline),
      ])
    ),
  };
};

export const toRich = (lines: readonly Line[]): Rich => {
  const blocks: Block[] = [];
  let paragraph: Line[] = [];
  let open: { style: LineKind; count: number }[] = [];
  let tail: Extract<Block, { _tag: "List" }> | null = null;
  const flush = () => {
    const block = section(paragraph);
    if (block !== null) {
      blocks.push(block);
    }
    paragraph = [];
  };
  for (const line of lines) {
    if (line.kind === "para") {
      paragraph.push(line);
      open = [];
      tail = null;
      continue;
    }
    flush();
    const style = line.kind;
    const current = open[line.indent];
    const continues =
      line.fresh !== true && current !== undefined && current.style === style;
    open = open.slice(0, line.indent + 1);
    if (!continues) {
      open[line.indent] = { style, count: 0 };
    }
    const level = open[line.indent] ?? { style, count: 0 };
    const item = merge(line.pieces.map(toInline));
    if (
      tail !== null &&
      tail.indent === line.indent &&
      tail.style === style &&
      continues
    ) {
      tail.items.push(item);
    } else {
      const offset: number = style === "ordered" ? level.count : 0;
      tail = {
        _tag: "List",
        style,
        indent: line.indent,
        items: [item],
        ...(offset === 0 ? {} : { offset }),
      };
      blocks.push(tail);
    }
    level.count += 1;
  }
  flush();
  return { blocks };
};

const inlineText = (inline: Inline) =>
  inline._tag === "Text" ? inline.text : pieceText(inline);

const PROTOCOL = /^https?:\/\//;

const shownText = (inline: Inline) =>
  inline._tag === "Link"
    ? inline.url.replace(PROTOCOL, "")
    : inlineText(inline);

export const richOutline = (rich: Rich, shown = false): OutlineLine[] => {
  const text = shown ? shownText : inlineText;
  return rich.blocks.flatMap((block): OutlineLine[] =>
    block._tag === "Section"
      ? block.inlines
          .map(text)
          .join("")
          .split("\n")
          .map((line) => ({ kind: "para", indent: 0, text: line }))
      : block.items.map((item) => ({
          kind: block.style,
          indent: block.indent,
          text: item.map(text).join(""),
        }))
  );
};

const trimEnds = (lines: readonly OutlineLine[]) => {
  const empty = (line: OutlineLine) =>
    line.kind === "para" && line.text.trim() === "";
  const first = lines.findIndex((line) => !empty(line));
  return first === -1
    ? []
    : lines.slice(first, lines.findLastIndex((line) => !empty(line)) + 1);
};

export const modelOutline = (lines: readonly Line[]): OutlineLine[] =>
  trimEnds(
    lines.map((line) => ({
      kind: line.kind,
      indent: line.kind === "para" ? 0 : line.indent,
      text: lineText(line).trim(),
    }))
  );

export const normalOutline = (lines: readonly OutlineLine[]) =>
  trimEnds(lines.map((line) => ({ ...line, text: line.text.trim() })));

export const sheetLine = (rich: Rich) =>
  rich.blocks
    .map((block) =>
      block._tag === "Section"
        ? block.inlines.map(shownText).join("")
        : block.items.map((item) => item.map(shownText).join("")).join(" ")
    )
    .join(" ");
