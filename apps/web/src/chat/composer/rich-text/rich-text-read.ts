import type {
  Inline,
  RichText,
  RichTextBlock,
  TextStyle,
} from "@avazal/schema/chat/messages/rich-text";
import { plainSpaces } from "@/chat/composer/editor/chars";
import { readToken } from "@/chat/composer/editor/composer-tokens";
import { splitLinks } from "@/chat/composer/rich-text/links";
import {
  sameStyle,
  styleField,
  styleOfTag,
} from "@/chat/composer/rich-text/text-styles";

const ELEMENT_NODE = 1;
const TEXT_NODE = 3;
const NEWLINE: Inline = { _tag: "Text", text: "\n" };
const LINE_TAGS = new Set(["DIV", "P", "LI", "H1", "H2", "H3"]);
const TRAILING_NEWLINE = /\n$/;
const LIST_TAGS = new Set(["UL", "OL"]);
const CONTAINER_TAGS = new Set(["DIV", "P"]);
const BLOCK_TAGS = new Set([
  ...LIST_TAGS,
  ...CONTAINER_TAGS,
  "BLOCKQUOTE",
  "PRE",
]);

const isElement = (node: Node): node is Element =>
  node.nodeType === ELEMENT_NODE;

const isText = (node: Node): node is Text => node.nodeType === TEXT_NODE;

const endsWithNewline = (out: readonly Inline[]) => {
  const last = out.at(-1);
  return last?._tag === "Text" && last.text.endsWith("\n");
};

const readChildren = (parent: Node, style: TextStyle, out: Inline[]) => {
  const children = [...parent.childNodes];
  for (const [index, child] of children.entries()) {
    readNode(child, style, out, index === children.length - 1);
  }
};

const readLink = (element: Element, style: TextStyle, out: Inline[]) => {
  const url = element.getAttribute("href") ?? "";
  const text = plainSpaces(element.textContent ?? "");
  out.push({
    _tag: "Link",
    url,
    ...(text === "" || text === url ? {} : { text }),
    ...styleField(style),
  });
};

const readText = (text: string, style: TextStyle, out: Inline[]) => {
  const parts = style.code
    ? [{ _tag: "Text", text } as const]
    : splitLinks(text);
  for (const part of parts) {
    out.push(
      part._tag === "Link"
        ? {
            _tag: "Link",
            url: part.url,
            ...(part.text === part.url ? {} : { text: part.text }),
            ...styleField(style),
          }
        : { _tag: "Text", text: part.text, ...styleField(style) }
    );
  }
};

function readNode(node: Node, style: TextStyle, out: Inline[], last: boolean) {
  if (isText(node)) {
    const text = plainSpaces(node.data);
    if (text !== "") {
      readText(text, style, out);
    }
    return;
  }
  if (!isElement(node)) {
    return;
  }
  const token = readToken(node);
  if (token !== null) {
    out.push(token);
    return;
  }
  const tag = node.tagName.toUpperCase();
  if (tag === "BR") {
    if (!last) {
      out.push(NEWLINE);
    }
    return;
  }
  if (tag === "A" && node.getAttribute("href")) {
    readLink(node, style, out);
    return;
  }
  if (LINE_TAGS.has(tag) && out.length > 0 && !endsWithNewline(out)) {
    out.push(NEWLINE);
  }
  const key = styleOfTag(tag);
  readChildren(node, key === null ? style : { ...style, [key]: true }, out);
}

const mergeInlines = (inlines: readonly Inline[]): Inline[] =>
  inlines.reduce<Inline[]>((merged, inline) => {
    const previous = merged.at(-1);
    if (
      inline._tag === "Text" &&
      previous?._tag === "Text" &&
      sameStyle(previous.style, inline.style)
    ) {
      merged[merged.length - 1] = {
        ...previous,
        text: previous.text + inline.text,
      };
      return merged;
    }
    merged.push(inline);
    return merged;
  }, []);

const isBlank = (line: readonly Inline[]) =>
  line.every((inline) => inline._tag === "Text" && inline.text.trim() === "");

const trimBlankLines = (lines: readonly Inline[][]) => {
  const first = lines.findIndex((line) => !isBlank(line));
  if (first === -1) {
    return [];
  }
  const last = lines.findLastIndex((line) => !isBlank(line));
  return lines.slice(first, last + 1);
};

const joinLines = (lines: readonly Inline[][]) =>
  mergeInlines(
    lines.flatMap((line, index) => (index === 0 ? line : [NEWLINE, ...line]))
  );

const readInlines = (node: Node) => {
  const out: Inline[] = [];
  readChildren(node, {}, out);
  return mergeInlines(out);
};

const readList = (list: Element, level: number, blocks: RichTextBlock[]) => {
  const style = list.tagName.toUpperCase() === "OL" ? "ordered" : "bullet";
  let offset =
    style === "ordered"
      ? Math.max(0, (Number(list.getAttribute("start")) || 1) - 1)
      : 0;
  let items: Inline[][] = [];
  const flush = () => {
    if (items.length > 0) {
      blocks.push({
        _tag: "List",
        style,
        indent: level,
        items,
        ...(offset === 0 ? {} : { offset }),
      });
      offset += style === "ordered" ? items.length : 0;
    }
    items = [];
  };
  for (const child of list.children) {
    if (LIST_TAGS.has(child.tagName.toUpperCase())) {
      flush();
      readList(child, level + 1, blocks);
      continue;
    }
    const nested = [...child.children].filter((element) =>
      LIST_TAGS.has(element.tagName.toUpperCase())
    );
    const out: Inline[] = [];
    for (const node of child.childNodes) {
      if (!(isElement(node) && LIST_TAGS.has(node.tagName.toUpperCase()))) {
        readNode(node, {}, out, node === child.lastChild);
      }
    }
    items.push(mergeInlines(out));
    if (nested.length > 0) {
      flush();
      for (const inner of nested) {
        readList(inner, level + 1, blocks);
      }
    }
  }
  flush();
};

const readCode = (element: Element): RichTextBlock | null => {
  const text = plainSpaces(element.textContent ?? "").replace(
    TRAILING_NEWLINE,
    ""
  );
  const language = element.getAttribute("data-language");
  return text.trim() === ""
    ? null
    : {
        _tag: "Code",
        inlines: [{ _tag: "Text", text }],
        ...(language ? { language } : {}),
      };
};

const holdsBlocks = (element: Element) =>
  [...element.children].some((child) =>
    BLOCK_TAGS.has(child.tagName.toUpperCase())
  );

const blockChildren = (parent: Node): Node[] =>
  [...parent.childNodes].flatMap((node) =>
    isElement(node) &&
    CONTAINER_TAGS.has(node.tagName.toUpperCase()) &&
    holdsBlocks(node)
      ? blockChildren(node)
      : [node]
  );

export const readRichText = (root: Element): RichText => {
  const blocks: RichTextBlock[] = [];
  let lines: Inline[][] = [];
  let run: Inline[] | null = null;
  const endRun = () => {
    if (run !== null) {
      lines.push(mergeInlines(run));
      run = null;
    }
  };
  const flush = () => {
    endRun();
    const kept = trimBlankLines(lines);
    if (kept.length > 0) {
      blocks.push({ _tag: "Section", inlines: joinLines(kept) });
    }
    lines = [];
  };
  const children = blockChildren(root);
  children.forEach((node, index) => {
    const tag = isElement(node) ? node.tagName.toUpperCase() : "";
    if (LIST_TAGS.has(tag) && isElement(node)) {
      flush();
      readList(node, 0, blocks);
    } else if (tag === "BLOCKQUOTE") {
      flush();
      const inlines = readInlines(node);
      if (!isBlank(inlines)) {
        blocks.push({ _tag: "Quote", inlines });
      }
    } else if (tag === "PRE" && isElement(node)) {
      flush();
      const code = readCode(node);
      if (code !== null) {
        blocks.push(code);
      }
    } else if (LINE_TAGS.has(tag)) {
      endRun();
      lines.push(readInlines(node));
    } else {
      run ??= [];
      readNode(node, {}, run, index === children.length - 1);
    }
  });
  flush();
  return { blocks };
};
