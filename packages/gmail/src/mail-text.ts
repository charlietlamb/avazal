const NAMED: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ensp: " ",
  emsp: " ",
  thinsp: " ",
  zwnj: "‌",
  zwj: "‍",
  shy: "­",
  copy: "©",
  reg: "®",
  trade: "™",
  hellip: "…",
  mdash: "—",
  ndash: "–",
  lsquo: "‘",
  rsquo: "’",
  sbquo: "‚",
  ldquo: "“",
  rdquo: "”",
  bdquo: "„",
  laquo: "«",
  raquo: "»",
  bull: "•",
  middot: "·",
  times: "×",
  divide: "÷",
  deg: "°",
  plusmn: "±",
  para: "¶",
  sect: "§",
  euro: "€",
  pound: "£",
  yen: "¥",
  cent: "¢",
  larr: "←",
  rarr: "→",
  uarr: "↑",
  darr: "↓",
  hearts: "♥",
  check: "✓",
  frac12: "½",
  frac14: "¼",
  frac34: "¾",
};

const LATIN1_NAMES =
  "nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml";
const LATIN1_START = 0xa0;
const TYPOGRAPHIC: Readonly<Record<string, number>> = {
  OElig: 0x1_52,
  oelig: 0x1_53,
  Scaron: 0x1_60,
  scaron: 0x1_61,
  Yuml: 0x1_78,
  fnof: 0x1_92,
  circ: 0x2_c6,
  tilde: 0x2_dc,
  dagger: 0x20_20,
  Dagger: 0x20_21,
  permil: 0x20_30,
  prime: 0x20_32,
  Prime: 0x20_33,
  lsaquo: 0x20_39,
  rsaquo: 0x20_3a,
  minus: 0x22_12,
  infin: 0x22_1e,
  ne: 0x22_60,
  le: 0x22_64,
  ge: 0x22_65,
  asymp: 0x22_48,
};

const ENTITIES: Readonly<Record<string, string>> = {
  ...Object.fromEntries(
    LATIN1_NAMES.split(" ").map((name, index) => [
      name,
      String.fromCodePoint(LATIN1_START + index),
    ])
  ),
  ...Object.fromEntries(
    Object.entries(TYPOGRAPHIC).map(([name, code]) => [
      name,
      String.fromCodePoint(code),
    ])
  ),
  ...NAMED,
};

const ENTITY = /&(#[0-9]+|#x[0-9a-f]+|[a-z][a-z0-9]*);/gi;
const MAX_CODE_POINT = 0x10_ff_ff;
const C1_START = 0x80;
const C1_END = 0x9f;
const WINDOWS_1252 = new TextDecoder("windows-1252");

const numeric = (body: string) => {
  const hex = body[1] === "x" || body[1] === "X";
  const code = Number.parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10);
  if (code >= C1_START && code <= C1_END) {
    return WINDOWS_1252.decode(Uint8Array.of(code));
  }
  return code > 0 && code <= MAX_CODE_POINT
    ? String.fromCodePoint(code)
    : undefined;
};

export const decodeEntities = (text: string) =>
  text.replace(
    ENTITY,
    (entity, body: string) =>
      (body.startsWith("#")
        ? numeric(body)
        : (ENTITIES[body] ?? NAMED[body.toLowerCase()])) ?? entity
  );

const WHITESPACE = /\s+/g;

export const snippetText = (snippet: string) =>
  decodeEntities(snippet).replace(WHITESPACE, " ").trim();

const LINE_ENDINGS = /\r\n?/g;
const QUOTE_PREFIX = /^>+/;
const SIGNATURE_SEPARATOR = "-- ";
const BLANK_EDGES = /^(?:[ \t]*\n)+|(?:\n[ \t]*)+$/g;

export interface PlainOptions {
  readonly delsp: boolean;
  readonly flowed: boolean;
}

interface FlowedLine {
  readonly content: string;
  readonly depth: number;
  readonly soft: boolean;
}

const flowedLine = (line: string, delsp: boolean): FlowedLine => {
  const depth = QUOTE_PREFIX.exec(line)?.[0].length ?? 0;
  const stuffed = line.slice(depth);
  const content = stuffed.startsWith(" ") ? stuffed.slice(1) : stuffed;
  const soft = content.endsWith(" ") && content !== SIGNATURE_SEPARATOR;
  return {
    depth,
    soft,
    content: soft && delsp ? content.slice(0, -1) : content,
  };
};

const quotePrefix = (depth: number) =>
  depth === 0 ? "" : `${">".repeat(depth)} `;

const unflow = (lines: readonly string[], delsp: boolean) => {
  const out: string[] = [];
  let open: FlowedLine | undefined;
  for (const line of lines.map((each) => flowedLine(each, delsp))) {
    if (open !== undefined && open.depth === line.depth) {
      open = { ...line, content: open.content + line.content };
    } else {
      if (open !== undefined) {
        out.push(quotePrefix(open.depth) + open.content);
      }
      open = line;
    }
    if (!open.soft) {
      out.push(quotePrefix(open.depth) + open.content);
      open = undefined;
    }
  }
  if (open !== undefined) {
    out.push(quotePrefix(open.depth) + open.content);
  }
  return out;
};

const trimLineEnd = (line: string) =>
  line === SIGNATURE_SEPARATOR ? line : line.trimEnd();

export const plainText = (
  content: string,
  options: PlainOptions = { flowed: false, delsp: false }
) => {
  const lines = content.replace(LINE_ENDINGS, "\n").split("\n");
  const logical = options.flowed ? unflow(lines, options.delsp) : lines;
  return logical.map(trimLineEnd).join("\n").replace(BLANK_EDGES, "");
};

const TOKEN =
  /<!--[\s\S]*?(?:-->|$)|<!\[CDATA\[[\s\S]*?\]\]>|<!(?:[^>]*)>|<\?[^>]*>|<(\/?)([a-zA-Z][\w:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>|[^<]+|</g;
const SKIPPED = new Set([
  "script",
  "style",
  "head",
  "title",
  "xml",
  "template",
]);
const PARAGRAPHS = new Set([
  "p",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "ul",
  "ol",
  "table",
]);
const BLOCKS = new Set([
  "address",
  "article",
  "aside",
  "blockquote",
  "center",
  "dd",
  "div",
  "dl",
  "dt",
  "fieldset",
  "figure",
  "footer",
  "form",
  "header",
  "hr",
  "li",
  "main",
  "nav",
  "pre",
  "section",
  "tr",
]);
const CELLS = new Set(["td", "th"]);
const COMPACT_PARAGRAPH = /MsoNormal|margin\s*:\s*0(?:[a-z]+)?\s*(?:;|"|')/i;
const COLLAPSIBLE = /[ \t\n\r\f]+/g;
const LEADING_SPACE = /^ +/;

interface ListContext {
  count: number;
  readonly ordered: boolean;
}

class TextWriter {
  private out = "";
  private wantBreaks = 0;
  private quoteDepth = 0;
  private preDepth = 0;
  private readonly lists: ListContext[] = [];
  private readonly compactParagraphs: boolean[] = [];

  private trailingNewlines() {
    let count = 0;
    for (let index = this.out.length - 1; index >= 0; index--) {
      if (this.out[index] !== "\n") {
        break;
      }
      count += 1;
    }
    return count;
  }

  private atLineStart() {
    return this.out.length === 0 || this.out.endsWith("\n");
  }

  private flush() {
    if (this.out.length === 0) {
      this.wantBreaks = 0;
      return;
    }
    const missing = this.wantBreaks - this.trailingNewlines();
    if (missing > 0) {
      this.out += "\n".repeat(missing);
    }
    this.wantBreaks = 0;
  }

  private emit(text: string) {
    this.flush();
    if (this.atLineStart() && this.quoteDepth > 0) {
      this.out += quotePrefix(this.quoteDepth);
    }
    this.out += text;
  }

  breakAtLeast(count: number) {
    this.wantBreaks = Math.max(this.wantBreaks, count);
  }

  lineBreak() {
    this.flush();
    this.out += "\n";
  }

  text(raw: string) {
    if (raw.startsWith("<")) {
      return;
    }
    const decoded = decodeEntities(raw);
    if (this.preDepth > 0) {
      const lines = decoded.split("\n");
      lines.forEach((line, index) => {
        if (index > 0) {
          this.lineBreak();
        }
        if (line.length > 0) {
          this.emit(line);
        }
      });
      return;
    }
    const collapsed = decoded.replace(COLLAPSIBLE, " ");
    const text =
      this.atLineStart() && this.wantBreaks === 0
        ? collapsed.replace(LEADING_SPACE, "")
        : collapsed;
    if (text.length === 0 || (text === " " && this.wantBreaks > 0)) {
      return;
    }
    this.emit(this.wantBreaks > 0 ? text.replace(LEADING_SPACE, "") : text);
  }

  open(tag: string, attributes: string) {
    if (tag === "br") {
      this.lineBreak();
      return;
    }
    if (tag === "blockquote") {
      this.breakAtLeast(1);
      this.quoteDepth += 1;
      return;
    }
    if (tag === "pre") {
      this.breakAtLeast(1);
      this.preDepth += 1;
      return;
    }
    if (tag === "ul" || tag === "ol") {
      this.breakAtLeast(this.lists.length === 0 ? 2 : 1);
      this.lists.push({ ordered: tag === "ol", count: 0 });
      return;
    }
    if (tag === "li") {
      this.breakAtLeast(1);
      const list = this.lists.at(-1);
      if (list !== undefined) {
        list.count += 1;
        this.emit(
          `${"  ".repeat(this.lists.length - 1)}${list.ordered ? `${list.count}.` : "•"} `
        );
      }
      return;
    }
    if (tag === "p") {
      const compact = COMPACT_PARAGRAPH.test(attributes);
      this.compactParagraphs.push(compact);
      this.breakAtLeast(compact ? 1 : 2);
      return;
    }
    if (PARAGRAPHS.has(tag)) {
      this.breakAtLeast(2);
      return;
    }
    if (BLOCKS.has(tag)) {
      this.breakAtLeast(1);
    }
  }

  close(tag: string) {
    if (tag === "blockquote") {
      this.quoteDepth = Math.max(0, this.quoteDepth - 1);
      this.breakAtLeast(1);
      return;
    }
    if (tag === "pre") {
      this.preDepth = Math.max(0, this.preDepth - 1);
      this.breakAtLeast(1);
      return;
    }
    if (tag === "ul" || tag === "ol") {
      this.lists.pop();
      this.breakAtLeast(this.lists.length === 0 ? 2 : 1);
      return;
    }
    if (CELLS.has(tag)) {
      if (!this.atLineStart()) {
        this.out += " ";
      }
      return;
    }
    if (tag === "p") {
      this.breakAtLeast(this.compactParagraphs.pop() ? 1 : 2);
      return;
    }
    if (PARAGRAPHS.has(tag)) {
      this.breakAtLeast(2);
      return;
    }
    if (BLOCKS.has(tag)) {
      this.breakAtLeast(1);
    }
  }

  result() {
    return this.out;
  }
}

const NBSP = / /g;
const BLANK_RUNS = /\n{3,}/g;

const tidy = (text: string) =>
  text
    .split("\n")
    .map((line) => line.replace(NBSP, " ").trimEnd())
    .join("\n")
    .replace(BLANK_RUNS, "\n\n")
    .replace(BLANK_EDGES, "");

const HIDDEN =
  /(?:^|\s)hidden(?=\s|=|$)|style\s*=\s*["'][^"']*(?:display\s*:\s*none|visibility\s*:\s*hidden|mso-hide\s*:\s*all)/i;
const VOID = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "source",
  "track",
  "wbr",
]);

interface Skip {
  depth: number;
  readonly tag: string;
}

const startsSkip = (tag: string, attributes: string) =>
  !(VOID.has(tag) || attributes.trimEnd().endsWith("/")) &&
  (SKIPPED.has(tag) || HIDDEN.test(attributes));

const stillSkipping = (
  skip: Skip,
  tag: string | undefined,
  closing: string
) => {
  if (tag === skip.tag) {
    skip.depth += closing === "/" ? -1 : 1;
  }
  return skip.depth > 0;
};

export const htmlText = (html: string) => {
  const writer = new TextWriter();
  let skip: Skip | undefined;
  for (const [token, closing = "", rawTag, attributes = ""] of html.matchAll(
    TOKEN
  )) {
    const tag = rawTag?.toLowerCase();
    if (skip !== undefined) {
      skip = stillSkipping(skip, tag, closing) ? skip : undefined;
    } else if (tag === undefined) {
      writer.text(token);
    } else if (closing === "/") {
      writer.close(tag);
    } else if (startsSkip(tag, attributes)) {
      skip = { tag, depth: 1 };
    } else if (!HIDDEN.test(attributes)) {
      writer.open(tag, attributes);
    }
  }
  return tidy(writer.result());
};
