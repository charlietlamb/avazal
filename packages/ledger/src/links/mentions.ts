import {
  closingCue,
  hedgeCue,
  magicCue,
  mentionPatterns,
} from "./mention-patterns";

export interface Mention {
  readonly cue: "closing" | "magic" | "none";
  readonly field: string;
  readonly hedged: boolean;
  readonly kind: "url" | "key" | "repo-number" | "pr-number";
  readonly question: boolean;
  readonly quote: string;
  readonly target: string | number;
}

const skippedFields = new Set([
  "sha",
  "mergeCommitSha",
  "headRef",
  "baseRef",
  "branch",
  "prUrl",
  "ts",
  "threadTs",
  "channel",
  "channelId",
  "number",
  "repo",
  "identifier",
  "creatorEmail",
  "assigneeEmail",
  "authorEmail",
  "authorName",
  "displayName",
  "email",
  "mimetype",
  "name",
  "state",
  "team",
  "harness",
  "model",
  "environment",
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
        if (!skippedFields.has(key)) {
          visit(entry, path ? `${path}.${key}` : `data.${key}`, depth + 1);
        }
      }
    }
  };
  visit(data, "", 0);
  return fields;
};

const sentenceBreak = /(?<=[.!?])\s+|\n+/u;

const sentences = (value: string) =>
  value.split(sentenceBreak).filter((part) => part.trim().length > 0);

const cueOf = (cuesApply: boolean, before: string): Mention["cue"] => {
  if (!cuesApply) {
    return "none";
  }
  if (closingCue.test(before)) {
    return "closing";
  }
  return magicCue.test(before) ? "magic" : "none";
};

export const findMentions = (
  fields: readonly (readonly [string, string])[],
  cuesApply: boolean
): readonly Mention[] => {
  const found: Mention[] = [];
  const seen = new Set<string>();
  for (const [field, value] of fields) {
    const fieldHedged = hedgeCue.test(value);
    for (const sentence of sentences(value)) {
      const question = sentence.trim().endsWith("?");
      for (const pattern of mentionPatterns) {
        for (const match of sentence.matchAll(pattern.regex)) {
          const target = pattern.target(match);
          const dedupe = `${String(target)}|${field}`;
          if (target === undefined || seen.has(dedupe)) {
            continue;
          }
          seen.add(dedupe);
          found.push({
            kind: pattern.kind,
            target,
            field,
            cue: cueOf(cuesApply, sentence.slice(0, match.index)),
            hedged: fieldHedged,
            question,
            quote: sentence.trim().slice(0, 200),
          });
        }
      }
    }
  }
  return found;
};
