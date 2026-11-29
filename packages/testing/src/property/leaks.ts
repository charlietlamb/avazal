import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const SECRET_PATTERNS = [
  { name: "slack token", pattern: /xox[abeposr]-[A-Za-z0-9-]{10,}/g },
  { name: "slack app token", pattern: /xapp-\d-[A-Za-z0-9-]{10,}/g },
  {
    name: "agent key",
    pattern: /(?<![_A-Za-z0-9])avz_(?!upload_)[A-Za-z0-9_-]{16,}/g,
  },
  { name: "anthropic key", pattern: /sk-ant-[A-Za-z0-9_-]{16,}/g },
  {
    name: "openai key",
    pattern: /sk-(?!ant-)(?:proj-|svcacct-|admin-)?[A-Za-z0-9_-]{32,}/g,
  },
  { name: "github token", pattern: /gh[pousr]_[A-Za-z0-9]{30,}/g },
  { name: "bearer header", pattern: /Bearer\s+[A-Za-z0-9._~+/-]{20,}=*/gi },
  { name: "aws access key", pattern: /AKIA[0-9A-Z]{16}/g },
] as const;

export interface Leak {
  readonly excerpt: string;
  readonly kind: string;
  readonly source: string;
}

const CONTEXT = 24;

const around = (text: string, index: number, length: number, shown: string) =>
  `${text.slice(Math.max(0, index - CONTEXT), index)}${shown}${text.slice(index + length, index + length + CONTEXT)}`.replaceAll(
    "\n",
    " "
  );

export const findLeaks = (
  source: string,
  text: string,
  needles: readonly string[] = []
): Leak[] => {
  const secrets = SECRET_PATTERNS.flatMap(({ name, pattern }) =>
    Array.from(text.matchAll(pattern), (match) => ({
      source,
      kind: name,
      excerpt: around(
        text,
        match.index,
        match[0].length,
        `[${match[0].slice(0, 4)}…]`
      ),
    }))
  );
  const planted = needles.flatMap((needle) => {
    const index = text.indexOf(needle);
    return index < 0
      ? []
      : [
          {
            source,
            kind: "planted text",
            excerpt: around(text, index, needle.length, needle),
          },
        ];
  });
  return [...secrets, ...planted];
};

export const findLeaksInDir = (
  dir: string,
  needles: readonly string[] = []
): Leak[] =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .flatMap((entry) => {
      const path = join(entry.parentPath, entry.name);
      return findLeaks(path, readFileSync(path, "utf8"), needles);
    });
