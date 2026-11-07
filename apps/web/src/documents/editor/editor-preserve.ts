import { parserCtx, remarkCtx, serializerCtx } from "@milkdown/kit/core";
import type { Ctx } from "@milkdown/kit/ctx";
import type { Node } from "@milkdown/kit/prose/model";
import type { MarkdownNode } from "@milkdown/kit/transformer";
import { withSourceEnding } from "@/documents/editor/editor-markdown";

const CONTAINERS: ReadonlySet<string> = new Set([
  "doc",
  "bullet_list",
  "ordered_list",
  "list_item",
  "callout",
  "blockquote",
  "table",
  "table_header_row",
  "table_row",
]);
const CELLS: ReadonlySet<string> = new Set(["table_cell", "table_header"]);
const PIPE = /\|/g;
const CELL_EDGES = /^(\|?[ \t]*)([\s\S]*?)([ \t]*\|?)$/;
const LISTS: ReadonlySet<string> = new Set(["bullet_list", "ordered_list"]);
const CHECKBOX = /\[[ xX]\]/;
const FINAL_NEWLINE = /\n$/;

interface Span {
  readonly end: number;
  readonly start: number;
}

interface Piece {
  readonly origin: number | null;
  readonly text: string;
}

const spanOf = (node: MarkdownNode): Span | null => {
  const start = node.position?.start?.offset;
  const end = node.position?.end?.offset;
  return start === undefined || end === undefined ? null : { start, end };
};

const sameExceptChecked = (left: Node, right: Node) =>
  left.type === right.type &&
  Object.keys(left.attrs).every(
    (key) => key === "checked" || left.attrs[key] === right.attrs[key]
  );

const commonPrefix = (left: Node, right: Node) => {
  let at = 0;
  while (
    at < left.childCount &&
    at < right.childCount &&
    left.child(at).eq(right.child(at))
  ) {
    at++;
  }
  return at;
};

const commonSuffix = (left: Node, right: Node, prefix: number) => {
  let at = 0;
  while (
    at < left.childCount - prefix &&
    at < right.childCount - prefix &&
    left
      .child(left.childCount - 1 - at)
      .eq(right.child(right.childCount - 1 - at))
  ) {
    at++;
  }
  return at;
};

const indent = (text: string, column: number) =>
  text
    .replaceAll("\n", `\n${" ".repeat(column)}`)
    .replaceAll(/\n +\n/g, "\n\n");

export const preservingSerializer = (ctx: Ctx, source: string) => {
  const serialize = ctx.get(serializerCtx);
  const remark = ctx.get(remarkCtx);
  const original = ctx.get(parserCtx)(source);
  const tree = remark.runSync(remark.parse(source), source) as MarkdownNode;
  const columnAt = (offset: number) =>
    offset - (source.lastIndexOf("\n", offset - 1) + 1);

  const fresh = (node: Node, parent: Node, index: number) => {
    const schema = node.type.schema;
    const wrapped = LISTS.has(parent.type.name)
      ? parent.type.create(
          {
            ...parent.attrs,
            ...(parent.type.name === "ordered_list"
              ? { order: Number(parent.attrs.order ?? 1) + index }
              : {}),
          },
          [node]
        )
      : node;
    const doc = schema.topNodeType.createAndFill(null, [wrapped]);
    return doc === null ? null : serialize(doc).replace(FINAL_NEWLINE, "");
  };

  const childSpans = (md: MarkdownNode) => (md.children ?? []).map(spanOf);

  const preserve = (
    before: Node,
    md: MarkdownNode,
    span: Span,
    after: Node
  ): string | null => {
    if (before.eq(after)) {
      return source.slice(span.start, span.end);
    }
    if (CELLS.has(after.type.name)) {
      return cell(span, after);
    }
    const spans = childSpans(md);
    if (
      !(CONTAINERS.has(after.type.name) && sameExceptChecked(before, after)) ||
      spans.length !== before.childCount ||
      spans.length === 0 ||
      spans.some((child) => child === null)
    ) {
      return null;
    }
    const children = spans as Span[];
    const first = children[0] as Span;
    const last = children.at(-1) as Span;
    const head = source
      .slice(span.start, first.start)
      .replace(CHECKBOX, after.attrs.checked === true ? "[x]" : "[ ]");
    const pieces = middlePieces(before, md, children, after);
    if (pieces === null) {
      return null;
    }
    const gap = (left: Piece, right: Piece) => {
      const at =
        left.origin ?? (right.origin === null ? null : right.origin - 1);
      const next = at === null ? undefined : children[at + 1];
      const current = at === null ? undefined : children[at];
      if (current !== undefined && next !== undefined) {
        return source.slice(current.end, next.start);
      }
      const fallback = children[1];
      return fallback === undefined
        ? "\n\n"
        : source.slice(first.end, fallback.start);
    };
    const body = pieces
      .map((piece, index) => {
        const previous = pieces[index - 1];
        return previous === undefined
          ? piece.text
          : gap(previous, piece) + piece.text;
      })
      .join("");
    return head + body + source.slice(last.end, span.end);
  };

  const cell = (span: Span, after: Node) => {
    const content = after.firstChild;
    const text =
      content === null ? "" : fresh(content, after, 0)?.replace(PIPE, "\\|");
    if (text === undefined || text.includes("\n")) {
      return null;
    }
    const raw = source.slice(span.start, span.end);
    const [, lead = "", , trail = ""] = CELL_EDGES.exec(raw) ?? [];
    return lead + text + trail;
  };

  const changedPiece = (
    before: Node,
    md: MarkdownNode,
    after: Node,
    at: number,
    { column, paired }: { readonly column: number; readonly paired?: Span }
  ): Piece | null => {
    const mdChild = md.children?.[at];
    const preserved =
      paired === undefined || mdChild === undefined
        ? null
        : preserve(before.child(at), mdChild, paired, after.child(at));
    if (preserved !== null) {
      return { origin: at, text: preserved };
    }
    const text = fresh(after.child(at), after, at);
    return text === null
      ? null
      : {
          origin: paired === undefined ? null : at,
          text: indent(text, column),
        };
  };

  const middlePieces = (
    before: Node,
    md: MarkdownNode,
    children: readonly Span[],
    after: Node
  ): Piece[] | null => {
    const prefix = commonPrefix(before, after);
    const suffix = commonSuffix(before, after, prefix);
    const kept = (at: number): Piece => {
      const child = children[at] as Span;
      return { origin: at, text: source.slice(child.start, child.end) };
    };
    const pieces: Piece[] = [];
    for (let at = 0; at < prefix; at++) {
      pieces.push(kept(at));
    }
    const removed = before.childCount - prefix - suffix;
    const added = after.childCount - prefix - suffix;
    const column = columnAt(
      (children[prefix] ?? children[0] ?? { start: 0 }).start
    );
    for (let at = prefix; at < prefix + added; at++) {
      const piece = changedPiece(before, md, after, at, {
        column,
        paired: removed === added ? children[at] : undefined,
      });
      if (piece === null) {
        return null;
      }
      if (piece.text !== "") {
        pieces.push(piece);
      }
    }
    for (let at = before.childCount - suffix; at < before.childCount; at++) {
      pieces.push(kept(at));
    }
    return pieces;
  };

  return (doc: Node): string => {
    if (doc.eq(original)) {
      return source;
    }
    const kept =
      doc.childCount === 0
        ? null
        : preserve(original, tree, { start: 0, end: source.length }, doc);
    return kept ?? withSourceEnding(source, serialize(doc));
  };
};
