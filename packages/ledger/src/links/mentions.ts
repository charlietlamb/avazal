import { closingCue, hedgeCue, magicCue, mentionPatterns } from "./mention-patterns";

export interface Mention {
  readonly kind: "url" | "key" | "repo-number" | "pr-number";
  readonly target: string | number;
  readonly field: string;
  readonly cue: "closing" | "magic" | "none";
  readonly hedged: boolean;
  readonly question: boolean;
  readonly quote: string;
}

const structuralFields = new Set([
  "sha",
  "mergeCommitSha",
  "headRef",
  "baseRef",
  "branch",
  "prUrl",
  "ts",
  "threadTs",
  "channelId",
  "number",
  "repo",
  "identifier",
  "creatorEmail",
  "assigneeEmail",
]);

export const textFields = (
  title: string,
  text: string | undefined,
  data: unknown
): readonly (readonly [string, string])[] => {
  const fields: [string, string][] = [["title", title]];
  if (text) {
    fields.push(["text", text]);
  }
  const visit = (value: unknown, path: string, depth: number) => {
    if (typeof value === "string" && path) {
      fields.push([path, value]);
    } else if (value && typeof value === "object" && depth < 4) {
      for (const [key, entry] of Object.entries(value)) {
        if (!structuralFields.has(key)) {
          visit(entry, path ? `${path}.${key}` : `data.${key}`, depth + 1);
        }
      }
    }
  };
  visit(data, "", 0);
  return fields;
};

const sentences = (value: string) =>
  value.split(/(?<=[.!?])\s+|\n+/u).filter((part) => part.trim().length > 0);

export const findMentions = (
  fields: readonly (readonly [string, string])[],
  cuesApply: boolean
): readonly Mention[] => {
  const found: Mention[] = [];
  const seen = new Set<string>();
  for (const [field, value] of fields) {
    for (const sentence of sentences(value)) {
      const hedged = hedgeCue.test(sentence);
      const question = sentence.trim().endsWith("?");
      for (const pattern of mentionPatterns) {
        for (const match of sentence.matchAll(pattern.regex)) {
          const target = pattern.target(match);
          const dedupe = `${String(target)}|${field}`;
          if (target === undefined || seen.has(dedupe)) {
            continue;
          }
          seen.add(dedupe);
          const before = sentence.slice(0, match.index);
          const cue = cueOf(cuesApply, before);
          found.push({
            kind: pattern.kind,
            target,
            field,
            cue,
            hedged,
            question,
            quote: sentence.trim().slice(0, 200),
          });
        }
      }
    }
  }
  return found;
};

const cueOf = (cuesApply: boolean, before: string): Mention["cue"] => {
  if (!cuesApply) {
    return "none";
  }
  if (closingCue.test(before)) {
    return "closing";
  }
  return magicCue.test(before) ? "magic" : "none";
};
