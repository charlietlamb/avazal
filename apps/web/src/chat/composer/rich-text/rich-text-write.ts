import type {
  Inline,
  RichText,
  RichTextBlock,
  TextStyle,
} from "@avazal/schema/chat/messages/rich-text";
import {
  type TokenLabels,
  tokenElement,
} from "@/chat/composer/editor/composer-tokens";
import { activeKeys, STYLE_TAG } from "@/chat/composer/rich-text/text-styles";

const styled = (doc: Document, node: Node, style: TextStyle | undefined) =>
  activeKeys(style).reduceRight<Node>((inner, key) => {
    const wrapper = doc.createElement(STYLE_TAG[key]);
    wrapper.append(inner);
    return wrapper;
  }, node);

const inlineNode = (
  doc: Document,
  inline: Inline,
  labels: TokenLabels
): Node => {
  switch (inline._tag) {
    case "Text":
      return styled(doc, doc.createTextNode(inline.text), inline.style);
    case "Link": {
      const link = doc.createElement("a");
      link.setAttribute("href", inline.url);
      link.textContent = inline.text ?? inline.url;
      return styled(doc, link, inline.style);
    }
    case "Date":
      return doc.createTextNode(inline.fallback);
    case "Color":
      return doc.createTextNode(inline.value);
    default:
      return tokenElement(doc, inline, labels);
  }
};

const splitLines = (inlines: readonly Inline[]): Inline[][] =>
  inlines.reduce<Inline[][]>(
    (lines, inline) => {
      if (inline._tag !== "Text" || !inline.text.includes("\n")) {
        lines.at(-1)?.push(inline);
        return lines;
      }
      inline.text.split("\n").forEach((text, index) => {
        if (index > 0) {
          lines.push([]);
        }
        if (text !== "") {
          lines.at(-1)?.push({ ...inline, text });
        }
      });
      return lines;
    },
    [[]]
  );

const fill = (
  doc: Document,
  parent: Element,
  inlines: readonly Inline[],
  labels: TokenLabels
) => {
  if (inlines.length === 0) {
    parent.append(doc.createElement("br"));
    return parent;
  }
  for (const inline of inlines) {
    parent.append(inlineNode(doc, inline, labels));
  }
  return parent;
};

const blockNodes = (
  doc: Document,
  block: RichTextBlock,
  labels: TokenLabels
): readonly Node[] => {
  switch (block._tag) {
    case "Section":
      return splitLines(block.inlines).map((line) =>
        fill(doc, doc.createElement("div"), line, labels)
      );
    case "Quote": {
      const quote = doc.createElement("blockquote");
      splitLines(block.inlines).forEach((line, index) => {
        if (index > 0) {
          quote.append(doc.createElement("br"));
        }
        for (const inline of line) {
          quote.append(inlineNode(doc, inline, labels));
        }
      });
      return [quote];
    }
    case "Code": {
      const pre = doc.createElement("pre");
      if (block.language) {
        pre.setAttribute("data-language", block.language);
      }
      pre.textContent = block.inlines
        .map((inline) =>
          inline._tag === "Text" ? inline.text : (inline.text ?? inline.url)
        )
        .join("");
      return [pre];
    }
    default:
      return listNodes(doc, block, labels);
  }
};

type ListBlock = Extract<RichTextBlock, { readonly _tag: "List" }>;

const listElement = (doc: Document, block: ListBlock, offset: number) => {
  const list = doc.createElement(block.style === "ordered" ? "ol" : "ul");
  if (block.indent > 0) {
    list.setAttribute("data-indent", String(block.indent));
  }
  if (block.style === "ordered" && offset > 0) {
    list.setAttribute("start", String(offset + 1));
  }
  return list;
};

const listNodes = (
  doc: Document,
  block: ListBlock,
  labels: TokenLabels
): readonly Node[] => {
  const nodes: Node[] = [];
  let list: Element | null = null;
  block.items.forEach((item, index) => {
    const [first = [], ...rest] = splitLines(item);
    if (list === null) {
      list = listElement(doc, block, (block.offset ?? 0) + index);
      nodes.push(list);
    }
    list.append(fill(doc, doc.createElement("li"), first, labels));
    if (rest.length > 0) {
      nodes.push(
        ...rest.map((line) => fill(doc, doc.createElement("div"), line, labels))
      );
      list = null;
    }
  });
  return nodes;
};

export const writeRichText = (
  doc: Document,
  content: RichText,
  labels: TokenLabels
): DocumentFragment => {
  const fragment = doc.createDocumentFragment();
  for (const block of content.blocks) {
    fragment.append(...blockNodes(doc, block, labels));
  }
  return fragment;
};
