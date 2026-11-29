import type { DocBlock } from "@avazal/schema/shared/api";

export const MAX_DOC_BLOCKS = 2000;
export const MAX_BLOCK_TEXT = 4000;

const TOKEN = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)([^<>]*)>|([^<]+)/g;
const BLOCK_TAGS = new Set(["h1", "h2", "h3", "p", "li", "pre", "blockquote"]);
const HEADINGS = new Set(["h1", "h2", "h3"]);
const HIDDEN = new Set(["script", "style", "template"]);
const CHECKLIST = /data-section-style=["']7["']/;
const CHECKED = /class=["'][^"']*\bchecked\b/;
const ENTITY = /&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,6});/gi;
const SPACES = /\s+/g;
const NAMED: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

type OpenKind = "Title" | "Heading" | "Paragraph" | "Check";

interface Open {
  readonly checked: boolean;
  readonly kind: OpenKind;
  text: string;
}

const codePoint = (entity: string) => {
  const value = entity.startsWith("#x")
    ? Number.parseInt(entity.slice(2), 16)
    : Number.parseInt(entity.slice(1), 10);
  return value > 0 && value <= 0x10_ff_ff
    ? String.fromCodePoint(value)
    : undefined;
};

const decoded = (text: string) =>
  text.replace(
    ENTITY,
    (whole, entity: string) =>
      (entity.startsWith("#")
        ? codePoint(entity.toLowerCase())
        : NAMED[entity.toLowerCase()]) ?? whole
  );

const blockOf = (open: Open): DocBlock | undefined => {
  const text = open.text.replace(SPACES, " ").trim().slice(0, MAX_BLOCK_TEXT);
  if (text === "" || open.kind === "Title") {
    return;
  }
  return open.kind === "Check"
    ? { _tag: "Check", text, checked: open.checked }
    : { _tag: open.kind, text };
};

const kindOf = (tag: string, checklist: boolean, first: boolean): OpenKind => {
  if (tag === "h1" && first) {
    return "Title";
  }
  if (HEADINGS.has(tag)) {
    return "Heading";
  }
  return tag === "li" && checklist ? "Check" : "Paragraph";
};

const makeReader = () => {
  const blocks: DocBlock[] = [];
  const checklists: boolean[] = [];
  let open: Open | undefined;
  let seenBlock = false;
  let hidden = false;

  const flush = () => {
    const block = open === undefined ? undefined : blockOf(open);
    if (block !== undefined) {
      blocks.push(block);
    }
    open = undefined;
  };

  const append = (text: string) => {
    open ??= { kind: "Paragraph", checked: false, text: "" };
    if (open.text.length < MAX_BLOCK_TEXT) {
      open.text += text;
    }
  };

  const text = (chunk: string) => {
    if (!hidden) {
      append(decoded(chunk));
    }
  };

  const start = (tag: string, attributes: string) => {
    flush();
    open = {
      kind: kindOf(tag, checklists.includes(true), !seenBlock),
      checked: CHECKED.test(attributes),
      text: "",
    };
    seenBlock = true;
  };

  const tag = (name: string, closing: boolean, attributes: string) => {
    if (HIDDEN.has(name)) {
      hidden = !closing;
    } else if (name === "div") {
      if (closing) {
        checklists.pop();
      } else {
        checklists.push(CHECKLIST.test(attributes));
      }
    } else if (name === "br" && open !== undefined) {
      append(" ");
    } else if (BLOCK_TAGS.has(name)) {
      if (closing) {
        flush();
      } else {
        start(name, attributes);
      }
    }
  };

  const done = () => {
    flush();
    return blocks.slice(0, MAX_DOC_BLOCKS);
  };

  return { full: () => blocks.length >= MAX_DOC_BLOCKS, text, tag, done };
};

export const docBlocks = (html: string): readonly DocBlock[] => {
  const reader = makeReader();
  for (const [, closing, name, attributes = "", text] of html.matchAll(TOKEN)) {
    if (reader.full()) {
      break;
    }
    if (text === undefined) {
      reader.tag(name?.toLowerCase() ?? "", closing === "/", attributes);
    } else {
      reader.text(text);
    }
  }
  return reader.done();
};
