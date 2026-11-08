import { describe, expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { type EmailView, emailDocument } from "@/mail/email/email-html";
import { useDom } from "@/mail/fixtures/dom";
import { EMAIL_CORPUS } from "@/mail/fixtures/emails";

const THEME = {
  fontFamily: "-apple-system, BlinkMacSystemFont, sans-serif",
  ink: "rgb(40, 40, 40)",
  link: "rgb(10, 10, 10)",
  muted: "rgb(150, 150, 150)",
  quiet: "rgb(110, 110, 110)",
};
const FOLDED: EmailView = { original: false, showQuoted: false };
const UNFOLDED: EmailView = { original: false, showQuoted: true };
const NOT_TEXT = new Set(["STYLE", "SCRIPT", "NOSCRIPT", "TEMPLATE", "TITLE"]);
const SPACES = /[\s\u00a0]+/g;
const FRAME_POLICY = /<meta http-equiv="Content-Security-Policy"[^>]*>/;
const NO_SPACES = /\s+/g;

const HTML = EMAIL_CORPUS.flatMap((fixture) =>
  fixture.html === null ? [] : [[fixture.slug, fixture] as const]
);

const parse = (srcDoc: string) => new JSDOM(srcDoc).window.document;

const textOf = (srcDoc: string) => {
  const document = parse(srcDoc);
  const walker = document.createTreeWalker(document.body, 4);
  const parts: string[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!NOT_TEXT.has(node.parentElement?.tagName ?? "")) {
      parts.push(node.textContent ?? "");
    }
  }
  return parts.join(" ").replace(SPACES, " ");
};

const normalised = (text: string) => text.replace(SPACES, " ").trim();

const render = (html: string, view: EmailView, dark = false) =>
  emailDocument(html, view, THEME, dark);

useDom();

const RENDER_TIMEOUT_MS = 120_000;

describe("HTML corpus", () => {
  test.each(HTML)(
    "%s classifies its surface in light and dark",
    (_, f) => {
      expect({
        light: render(f.html, FOLDED).surface,
        dark: render(f.html, FOLDED, true).surface,
      }).toEqual({ ...f.expected.surface });
    },
    RENDER_TIMEOUT_MS
  );

  test.each(HTML)(
    "%s shows its own text and folds history",
    (_, f) => {
      const folded = render(f.html, FOLDED);
      const text = textOf(folded.srcDoc);
      expect({
        quoted: folded.hasQuoted,
        missing: f.expected.present.filter(
          (snippet) => !text.includes(normalised(snippet))
        ),
        leaked: f.expected.folded.filter((snippet) =>
          text.includes(normalised(snippet))
        ),
      }).toEqual({ quoted: f.expected.quoted, missing: [], leaked: [] });
    },
    RENDER_TIMEOUT_MS
  );

  test.each(HTML)(
    "%s shows its history when unfolded",
    (_, f) => {
      const text = textOf(render(f.html, UNFOLDED).srcDoc);
      expect(
        [...f.expected.present, ...f.expected.folded].filter(
          (snippet) => !text.includes(normalised(snippet))
        )
      ).toEqual([]);
    },
    RENDER_TIMEOUT_MS
  );

  test.each(HTML)(
    "%s keeps nothing dangerous",
    (_, f) => {
      const { srcDoc } = render(f.html, UNFOLDED);
      expect(srcDoc).toMatch(FRAME_POLICY);
      const markup = srcDoc
        .replace(FRAME_POLICY, "")
        .toLowerCase()
        .replace(NO_SPACES, "");
      const document = parse(srcDoc);
      expect({
        absent: f.expected.absent.filter((needle) =>
          markup.includes(needle.replace(NO_SPACES, ""))
        ),
        tags: [
          ...document.querySelectorAll(
            'script, iframe, frame, form, input, button, object, embed, base, link, audio, video, source, meta:not([http-equiv="Content-Security-Policy"])'
          ),
        ].map((element) => element.tagName.toLowerCase()),
        handlers: [...document.querySelectorAll("*")].flatMap((element) =>
          [...element.attributes]
            .filter((attribute) => attribute.name.startsWith("on"))
            .map((attribute) => attribute.name)
        ),
        links: [...document.querySelectorAll("a[href]")]
          .filter(
            (link) =>
              link.getAttribute("target") !== "_blank" ||
              link.getAttribute("rel") !== "noopener noreferrer"
          )
          .map((link) => link.getAttribute("href")),
      }).toEqual({ absent: [], tags: [], handlers: [], links: [] });
    },
    RENDER_TIMEOUT_MS
  );
});
