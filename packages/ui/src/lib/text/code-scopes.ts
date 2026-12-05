import type {
  CodeLines,
  CodeRun,
  CodeTone,
} from "@avazal/ui/lib/text/code-highlight";

const TONE_BY_SCOPE: ReadonlyMap<string, CodeTone> = new Map([
  ["comment", "comment"],
  ["doctag", "comment"],
  ["quote", "comment"],
  ["keyword", "keyword"],
  ["name", "keyword"],
  ["selector-tag", "keyword"],
  ["variable.language", "keyword"],
  ["attr", "keyword"],
  ["string", "string"],
  ["regexp", "string"],
  ["symbol", "string"],
  ["title.function", "function"],
  ["title.function.invoke", "function"],
  ["title.class", "type"],
  ["title.class.inherited", "type"],
  ["type", "type"],
  ["built_in", "type"],
  ["number", "number"],
  ["literal", "number"],
  ["subst", "plain"],
  ["params", "plain"],
]);

const SCOPE_CLASS = /^hljs-/;
const SUB_SCOPE = /_+$/;
const TOKEN = /<span class="([^"]+)">|<\/span>|[^<]+/g;
const ENTITY = /&(?:amp|lt|gt|quot|#x27);/g;
const ENTITIES: Readonly<Record<string, string>> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#x27;": "'",
};

export const scopeOf = (classes: string) =>
  classes
    .split(" ")
    .map((name) => name.replace(SCOPE_CLASS, "").replace(SUB_SCOPE, ""))
    .join(".");

export const codeTone = (scope: string): CodeTone | undefined =>
  TONE_BY_SCOPE.get(scope);

export const scopedLines = (html: string): CodeLines => {
  const lines: CodeRun[][] = [[]];
  const tones: CodeTone[] = ["plain"];
  for (const [token, classes] of html.matchAll(TOKEN)) {
    if (classes !== undefined) {
      tones.push(codeTone(scopeOf(classes)) ?? tones.at(-1) ?? "plain");
    } else if (token === "</span>") {
      tones.pop();
    } else {
      const tone = tones.at(-1) ?? "plain";
      token
        .replace(ENTITY, (entity) => ENTITIES[entity] ?? entity)
        .split("\n")
        .forEach((text, index) => {
          if (index > 0) {
            lines.push([]);
          }
          if (text.length > 0) {
            lines.at(-1)?.push({ text, tone });
          }
        });
    }
  }
  return lines.map((line) =>
    line.length === 0 ? [{ text: "", tone: "plain" }] : line
  );
};
