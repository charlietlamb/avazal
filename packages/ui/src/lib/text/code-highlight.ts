import { recentMap } from "@avazal/ui/lib/state/recent-map";
import type * as Highlights from "@pierre/highlights";

export type CodeTone =
  | "plain"
  | "keyword"
  | "string"
  | "function"
  | "type"
  | "number"
  | "comment";

interface CodeRun {
  readonly text: string;
  readonly tone: CodeTone;
}

export type CodeLines = readonly (readonly CodeRun[])[];

export interface Highlighter {
  readonly detectLanguage: (code: string) => string | null;
  readonly highlights: typeof Highlights;
}

const SCOPE = /^var\(--hls-([a-z]+)/;

const TONE_BY_SCOPE: ReadonlyMap<string, CodeTone> = new Map([
  ["comment", "comment"],
  ["keyword", "keyword"],
  ["tag", "keyword"],
  ["string", "string"],
  ["function", "function"],
  ["constructor", "function"],
  ["type", "type"],
  ["namespace", "type"],
  ["number", "number"],
  ["constant", "number"],
  ["boolean", "number"],
]);

const CSS_VARIABLES: Highlights.Theme = {
  name: "Avazal",
  appearance: "light",
  cssVariables: true,
  style: {},
};

const LANGUAGE_CLASS = /\blanguage-([\w+#-]+)/;

const HIGHLIGHTED_LIMIT = 256;

let loading: Promise<Highlighter> | null = null;
let loaded: Highlighter | null = null;
const listeners = new Set<() => void>();

export const loadHighlighter = (): Promise<Highlighter> => {
  loading ??= Promise.all([
    import("@pierre/highlights"),
    import("@avazal/ui/lib/text/code-language"),
  ]).then(([highlights, { detectLanguage }]) => {
    loaded = { highlights, detectLanguage };
    for (const listener of listeners) {
      listener();
    }
    return loaded;
  });
  return loading;
};

export const loadedHighlighter = (): Highlighter | null => loaded;

export const subscribeHighlighter = (listener: () => void) => {
  listeners.add(listener);
  loadHighlighter().catch(() => undefined);
  return () => {
    listeners.delete(listener);
  };
};

export const codeTone = (color: string | undefined): CodeTone =>
  TONE_BY_SCOPE.get(SCOPE.exec(color ?? "")?.[1] ?? "") ?? "plain";

export const plainLines = (code: string): CodeLines =>
  code.split("\n").map((line) => [{ text: line, tone: "plain" }]);

const resolveLanguage = (
  { highlights, detectLanguage }: Highlighter,
  code: string,
  language: string | null
) => {
  const named = language?.toLowerCase();
  if (named !== undefined && highlights.isSupportedLanguage(named)) {
    return named;
  }
  const detected = detectLanguage(code);
  return detected !== null && highlights.isSupportedLanguage(detected)
    ? detected
    : null;
};

const tokenize = (
  highlighter: Highlighter,
  code: string,
  language: string | null
): CodeLines => {
  const lang = resolveLanguage(highlighter, code, language);
  if (lang === null) {
    return plainLines(code);
  }
  try {
    return highlighter.highlights
      .codeToTokens(code, { lang, theme: CSS_VARIABLES })
      .tokens.map((line) =>
        line.map((token) => ({
          text: token.content,
          tone: codeTone(token.color),
        }))
      );
  } catch {
    return plainLines(code);
  }
};

const highlighted = recentMap<CodeLines>(HIGHLIGHTED_LIMIT);

export const highlightCode = (
  highlighter: Highlighter,
  code: string,
  language: string | null
): CodeLines => {
  const key = `${language ?? ""}\u0000${code}`;
  const cached = highlighted.get(key);
  if (cached !== undefined) {
    return cached;
  }
  const lines = tokenize(highlighter, code, language);
  highlighted.set(key, lines);
  return lines;
};

const runNode = (run: CodeRun) => {
  if (run.tone === "plain") {
    return document.createTextNode(run.text);
  }
  const span = document.createElement("span");
  span.dataset.tone = run.tone;
  span.textContent = run.text;
  return span;
};

export const highlightCodeIn = (root: ParentNode) => {
  const blocks = [...root.querySelectorAll("pre")].filter(
    (pre) => (pre.querySelector("code") ?? pre).childElementCount === 0
  );
  if (blocks.length === 0) {
    return;
  }
  loadHighlighter().then(
    (highlighter) => {
      for (const pre of blocks) {
        const target = pre.querySelector("code") ?? pre;
        const language =
          LANGUAGE_CLASS.exec(target.className)?.[1] ??
          pre.dataset.language ??
          null;
        const lines = highlightCode(
          highlighter,
          target.textContent ?? "",
          language
        );
        target.replaceChildren(
          ...lines.flatMap((line, index) => [
            ...line.map(runNode),
            ...(index < lines.length - 1
              ? [document.createTextNode("\n")]
              : []),
          ])
        );
      }
    },
    () => undefined
  );
};
