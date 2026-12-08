import { shortcodeText } from "@avazal/search/text/emoji";
import type { TextStyleFlags } from "@avazal/ui/lib/text/text-style";

export type SlackRun =
  | {
      readonly kind: "text";
      readonly text: string;
      readonly style?: TextStyleFlags;
    }
  | { readonly kind: "mention"; readonly text: string }
  | { readonly kind: "link"; readonly text: string; readonly url: string };

export type SlackBlock =
  | { readonly kind: "code"; readonly text: string }
  | { readonly kind: "quote" | "text"; readonly runs: readonly SlackRun[] };

const FENCE = /```([\s\S]*?)```/;
const FENCE_EDGE = /^\n|\n$/g;
const EDGE_LINES = /^\n+|\n+$/g;
const QUOTE = /^(?:>|&gt;) ?/;
const TOKEN = /<([@#!]?)([^>|]+)(?:\|([^>]*))?>/g;
const STYLE = /(^|[\s(])([*_~`])(\S(?:.*?\S)?)\2(?=$|[\s.,!?:;)])/g;
const ENTITY = /&(amp|lt|gt);/g;
const ENTITIES: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
};
const STYLES: Readonly<Record<string, TextStyleFlags>> = {
  "*": { bold: true },
  _: { italic: true },
  "~": { strike: true },
  "`": { code: true },
};
const BROADCASTS = new Set(["here", "channel", "everyone"]);

const unescaped = (text: string) =>
  text.replace(ENTITY, (_, name: string) => ENTITIES[name] ?? "");

const prose = (text: string) => shortcodeText(unescaped(text));

const styled = (text: string): SlackRun[] => {
  const runs: SlackRun[] = [];
  let from = 0;
  for (const match of text.matchAll(STYLE)) {
    const [whole, lead = "", mark = "", inner = ""] = match;
    runs.push(
      { kind: "text", text: prose(text.slice(from, match.index) + lead) },
      {
        kind: "text",
        text: mark === "`" ? unescaped(inner) : prose(inner),
        style: STYLES[mark],
      }
    );
    from = match.index + whole.length;
  }
  runs.push({ kind: "text", text: prose(text.slice(from)) });
  return runs.filter((run) => run.text !== "");
};

const tokenRun = ([
  ,
  sigil,
  target = "",
  written,
]: RegExpMatchArray): SlackRun => {
  const label = written ? unescaped(written) : undefined;
  switch (sigil) {
    case "@":
      return { kind: "mention", text: `@${label ?? "someone"}` };
    case "#":
      return { kind: "mention", text: `#${label ?? "channel"}` };
    case "!":
      return {
        kind: "mention",
        text: label ?? `@${BROADCASTS.has(target) ? target : "group"}`,
      };
    default:
      return {
        kind: "link",
        text: label === undefined ? unescaped(target) : shortcodeText(label),
        url: unescaped(target),
      };
  }
};

const runsOf = (text: string): SlackRun[] => {
  const runs: SlackRun[] = [];
  let from = 0;
  for (const match of text.matchAll(TOKEN)) {
    runs.push(...styled(text.slice(from, match.index)), tokenRun(match));
    from = match.index + match[0].length;
  }
  return [...runs, ...styled(text.slice(from))];
};

const proseBlocks = (text: string): SlackBlock[] =>
  text
    .replace(EDGE_LINES, "")
    .split("\n")
    .reduce<{ kind: "quote" | "text"; lines: string[] }[]>((groups, line) => {
      const kind = QUOTE.test(line) ? "quote" : "text";
      const body = line.replace(QUOTE, "");
      const last = groups.at(-1);
      if (last?.kind === kind) {
        last.lines.push(body);
      } else {
        groups.push({ kind, lines: [body] });
      }
      return groups;
    }, [])
    .map(({ kind, lines }) => ({ kind, runs: runsOf(lines.join("\n")) }))
    .filter((block) => block.runs.length > 0);

export const slackBlocks = (text: string): SlackBlock[] =>
  text
    .split(FENCE)
    .flatMap((part, index) =>
      index % 2 === 1
        ? [{ kind: "code", text: unescaped(part.replace(FENCE_EDGE, "")) }]
        : proseBlocks(part)
    );
