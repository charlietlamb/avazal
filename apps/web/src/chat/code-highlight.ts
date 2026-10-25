import type * as Highlights from "@pierre/highlights";

export type CodeTone =
  | "plain"
  | "keyword"
  | "string"
  | "function"
  | "type"
  | "number"
  | "comment";

export type CodeLines = readonly (readonly {
  readonly text: string;
  readonly tone: CodeTone;
}[])[];

type HighlightsModule = typeof Highlights;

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

let loading: Promise<HighlightsModule> | null = null;

export const loadHighlights = (): Promise<HighlightsModule> => {
  loading ??= import("@pierre/highlights");
  return loading;
};

export const codeTone = (color: string | undefined): CodeTone =>
  TONE_BY_SCOPE.get(SCOPE.exec(color ?? "")?.[1] ?? "") ?? "plain";

export const plainLines = (code: string): CodeLines =>
  code.split("\n").map((line) => [{ text: line, tone: "plain" }]);

export const highlightLines = (
  highlights: HighlightsModule,
  code: string,
  language: string
): CodeLines | null => {
  const lang = language.toLowerCase();
  if (!highlights.isSupportedLanguage(lang)) {
    return null;
  }
  try {
    return highlights
      .codeToTokens(code, { lang, theme: CSS_VARIABLES })
      .tokens.map((line) =>
        line.map((token) => ({
          text: token.content,
          tone: codeTone(token.color),
        }))
      );
  } catch {
    return null;
  }
};
