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
  block: Exclude<RichTextBlock, { readonly _tag: "List" }>,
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
    default: {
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
  }
};

type ListBlock = Extract<RichTextBlock, { readonly _tag: "List" }>;

const listTag = (block: ListBlock) => (block.style === "ordered" ? "OL" : "UL");

const outline = (doc: Document, labels: TokenLabels) => {
  const open: Element[] = [];
  const reuse = (block: ListBlock) => {
    const current = open[block.indent];
    if (current?.tagName !== listTag(block)) {
      return null;
    }
    open.length = block.indent + 1;
    return current;
  };
  const nest = (block: ListBlock, nodes: Node[]) => {
    const list = doc.createElement(listTag(block));
    const parent = open.at(-1);
    if (parent === undefined) {
      nodes.push(list);
    } else {
      parent.append(list);
    }
    open.push(list);
    return list;
  };
  const create = (block: ListBlock, offset: number, nodes: Node[]) => {
    open.length = Math.min(open.length, block.indent);
    let list = nest(block, nodes);
    while (open.length <= block.indent) {
      list = nest(block, nodes);
    }
    if (block.style === "ordered" && offset > 0) {
      list.setAttribute("start", String(offset + 1));
    }
    return list;
  };
  return {
    close: () => {
      open.length = 0;
    },
    write: (block: ListBlock): readonly Node[] => {
      const nodes: Node[] = [];
      block.items.forEach((item, index) => {
        const [first = [], ...rest] = splitLines(item);
        const list =
          reuse(block) ?? create(block, (block.offset ?? 0) + index, nodes);
        list.append(fill(doc, doc.createElement("li"), first, labels));
        if (rest.length > 0) {
          nodes.push(
            ...rest.map((line) =>
              fill(doc, doc.createElement("div"), line, labels)
            )
          );
          open.length = 0;
        }
      });
      return nodes;
    },
  };
};

export const writeRichText = (
  doc: Document,
  content: RichText,
  labels: TokenLabels
): DocumentFragment => {
  const fragment = doc.createDocumentFragment();
  const lists = outline(doc, labels);
  for (const block of content.blocks) {
    if (block._tag === "List") {
      fragment.append(...lists.write(block));
    } else {
      lists.close();
      fragment.append(...blockNodes(doc, block, labels));
    }
  }
  return fragment;
};
