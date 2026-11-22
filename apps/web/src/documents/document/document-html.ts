import { escapeHtml } from "@avazal/schema/mail/content/html-escape";
import {
  fencedDivClass,
  splitFencedDivs,
} from "@avazal/slack/canvas/canvas-fences";
import { slackFileImageId } from "@avazal/slack/canvas/canvas-images";
import {
  MASKED_TOKEN,
  maskSlackTokens,
  restoreSlackTokens,
} from "@avazal/slack/canvas/canvas-tokens";
import { inlineRefHtml } from "@avazal/ui/lib/text/inline-ref";
import DOMPurify from "dompurify";
import {
  Marked,
  Renderer,
  type RendererObject,
  type TokenizerAndRendererExtension,
} from "marked";
import { fileLinkAttributes } from "@/chat/media/file-links";
import { dedentOrphanLists } from "@/documents/editor/orphan-lists";
import { slackTokenLinkData } from "@/documents/slack/slack-token-click";
import {
  readSlackToken,
  type SlackTokenLabels,
  slackTokenFace,
} from "@/documents/slack/slack-tokens";

const FENCE_LINE = /^:{3,}[ \t]*(?:\{|[A-Za-z])/m;
const CODE_OR_TAG = /(<code[^>]*>[\s\S]*?<\/code>|<[^>]*>)/;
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
      kind: fencedDivClass(first.open) ?? "callout",
      raw: lines.length > used ? `${raw}\n` : raw,
      tokens: this.lexer.blockTokens(first.body, []),
    };
  },
  renderer(token) {
    return `<div data-callout="" data-kind="${escapeHtml(String(token.kind))}">${this.parser.parse(token.tokens ?? [])}</div>\n`;
  },
};

export type DocumentFileHref = (
  fileId: string,
  variant: "thumb" | "full"
) => string | null;

interface DocumentMarkupOptions {
  readonly fileHref: DocumentFileHref;
  readonly labels: SlackTokenLabels;
  readonly now: Date;
}

const attributes = (values: Readonly<Record<string, string>>) =>
  Object.entries(values)
    .map(([name, value]) => ` ${name}="${escapeHtml(value)}"`)
    .join("");

const LANGUAGE = /^\S+/;

const documentRenderer = (fileHref: DocumentFileHref): RendererObject => ({
  code(token) {
    const language = LANGUAGE.exec(token.lang ?? "")?.[0];
    const host = attributes({
      "data-code-copy": "",
      ...(language === undefined ? {} : { "data-language": language }),
    });
    return `<div data-code-block=""><div${host}></div>${Renderer.prototype.code.call(this, token)}</div>\n`;
  },
  image({ href, text }) {
    const fileId = slackFileImageId(href);
    const full = fileId === undefined ? null : fileHref(fileId, "full");
    const thumb = fileId === undefined ? null : fileHref(fileId, "thumb");
    if (fileId === undefined || full === null || thumb === null) {
      return false;
    }
    const link = attributes({
      href: full,
      "data-slack-file": fileId,
      "aria-label": `Open ${text || "image"}`,
      ...fileLinkAttributes("open", text || fileId),
    });
    return `<a${link}><img${attributes({ src: thumb, alt: text, loading: "lazy", decoding: "async" })}></a>`;
  },
});

const tokenMarkup = (raw: string, labels: SlackTokenLabels, now: Date) => {
  const token = readSlackToken(raw);
  const link = slackTokenLinkData(token);
  const focus =
    Object.keys(link).length === 0 ? "" : ' role="link" tabindex="0"';
  const { className, icon, label } = slackTokenFace(token, labels, now);
  return `<span data-slack-token="${escapeHtml(raw)}"${attributes(link)}${focus} class="${escapeHtml(className)}">${inlineRefHtml(escapeHtml, icon, label)}</span>`;
};

const literalTokens = (html: string, tokens: readonly string[]) =>
  restoreSlackTokens(html, tokens.map(escapeHtml));

export const documentMarkup = (
  markdown: string,
  { fileHref, labels, now }: DocumentMarkupOptions
): string => {
  const { masked, tokens } = maskSlackTokens(dedentOrphanLists(markdown));
  const parser = new Marked({
    extensions: [callout],
    renderer: documentRenderer(fileHref),
  });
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
  options: DocumentMarkupOptions
): DocumentFragment =>
  DOMPurify.sanitize(documentMarkup(markdown, options), {
    FORBID_TAGS: ["iframe", "style", "form", "script"],
    FORBID_ATTR: ["style"],
    ADD_ATTR: ["target", "download"],
    RETURN_DOM_FRAGMENT: true,
  });
