import { splitFencedDivs } from "@avazal/slack/canvas-fences";
import {
  MASKED_TOKEN,
  maskSlackTokens,
  restoreSlackTokens,
} from "@avazal/slack/canvas-tokens";
import DOMPurify from "dompurify";
import { Marked, type TokenizerAndRendererExtension } from "marked";
import { slackTokenLinkData } from "@/documents/slack-token-click";
import {
  readSlackToken,
  type SlackTokenLabels,
  slackTokenClass,
  slackTokenText,
} from "@/documents/slack-tokens";

const FENCE_LINE = /^:{3,}[ \t]*(?:\{|[A-Za-z])/m;
const CODE_OR_TAG = /(<code[^>]*>[\s\S]*?<\/code>|<[^>]*>)/;
const HTML_ESCAPES: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
const HTML_SPECIAL = /[&<>"']/g;

const escapeHtml = (value: string) =>
  value.replace(HTML_SPECIAL, (char) => HTML_ESCAPES[char] ?? char);

const lineCount = (text: string) => (text === "" ? 0 : text.split("\n").length);

const callout: TokenizerAndRendererExtension = {
  name: "callout",
  level: "block",
  start: (src) => src.match(FENCE_LINE)?.index,
  tokenizer(src) {
    if (!src.startsWith(":::")) {
      return;
    }
    const [first] = splitFencedDivs(src).segments;
    if (first?.kind !== "div") {
      return;
    }
    const lines = src.split("\n");
    const used =
      2 + Number(first.padStart) + Number(first.padEnd) + lineCount(first.body);
    const raw = lines.slice(0, used).join("\n");
    return {
      type: "callout",
      raw: lines.length > used ? `${raw}\n` : raw,
      tokens: this.lexer.blockTokens(first.body, []),
    };
  },
  renderer(token) {
    return `<div data-callout="">${this.parser.parse(token.tokens ?? [])}</div>\n`;
  },
};

const parser = new Marked({ extensions: [callout] });

const tokenMarkup = (raw: string, labels: SlackTokenLabels, now: Date) => {
  const token = readSlackToken(raw);
  const link = Object.entries(slackTokenLinkData(token));
  const linkMarkup = link
    .map(([name, value]) => ` ${name}="${escapeHtml(value)}"`)
    .join("");
  const focus = link.length === 0 ? "" : ' role="link" tabindex="0"';
  return `<span data-slack-token="${escapeHtml(raw)}"${linkMarkup}${focus} class="${escapeHtml(slackTokenClass(token))}">${escapeHtml(slackTokenText(token, labels, now))}</span>`;
};

const literalTokens = (html: string, tokens: readonly string[]) =>
  restoreSlackTokens(html, tokens.map(escapeHtml));

export const documentMarkup = (
  markdown: string,
  labels: SlackTokenLabels,
  now: Date
): string => {
  const { masked, tokens } = maskSlackTokens(markdown);
  const html = parser.parse(masked, { async: false });
  if (tokens.length === 0) {
    return html;
  }
  return html
    .split(CODE_OR_TAG)
    .map((part, index) =>
      index % 2 === 1
        ? literalTokens(part, tokens)
        : part.replace(MASKED_TOKEN, (_, at: string) =>
            tokenMarkup(tokens[Number(at)] ?? "", labels, now)
          )
    )
    .join("");
};

export const renderDocument = (
  markdown: string,
  labels: SlackTokenLabels,
  now: Date
): DocumentFragment =>
  DOMPurify.sanitize(documentMarkup(markdown, labels, now), {
    FORBID_TAGS: ["iframe", "style", "form", "script"],
    FORBID_ATTR: ["style"],
    RETURN_DOM_FRAGMENT: true,
  });
