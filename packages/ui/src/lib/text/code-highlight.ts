import { recentMap } from "@avazal/ui/lib/state/recent-map";

export type CodeTone =
  | "plain"
  | "keyword"
  | "string"
  | "function"
  | "type"
  | "number"
  | "comment";

export interface CodeRun {
  readonly text: string;
  readonly tone: CodeTone;
}

export type CodeLines = readonly (readonly CodeRun[])[];

export type Highlighter = typeof import("@avazal/ui/lib/text/code-language");

const LANGUAGE_CLASS = /\blanguage-([\w+#-]+)/;

const HIGHLIGHTED_LIMIT = 256;

let loading: Promise<Highlighter> | null = null;
let loaded: Highlighter | null = null;
const listeners = new Set<() => void>();

export const loadHighlighter = (): Promise<Highlighter> => {
  loading ??= import("@avazal/ui/lib/text/code-language").then((module) => {
    loaded = module;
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

export const plainLines = (code: string): CodeLines =>
  code.split("\n").map((line) => [{ text: line, tone: "plain" }]);

const resolveLanguage = (
  { detectLanguage, isSupportedLanguage }: Highlighter,
  code: string,
  language: string | null
) => {
  const named = language?.toLowerCase();
  return named !== undefined && isSupportedLanguage(named)
    ? named
    : detectLanguage(code);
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
    return highlighter.codeToLines(code, lang);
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
