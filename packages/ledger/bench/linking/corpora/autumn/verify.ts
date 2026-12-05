import { Either, Schema } from "effect";
import { ExportRow, isSlackTs } from "./row";

export interface Sensitive {
  readonly channels: readonly (string | null)[];
  readonly people: readonly (string | null)[];
  readonly places: readonly (string | null)[];
  readonly stamps: ReadonlySet<string>;
}

const OURS = new Set(["autumn", "avazal", "useautumn"]);
const LEGAL_TAIL =
  /\s+(?:inc|llc|ltd|corp|corporation|co|gmbh|limited|plc)\.?$/iu;
const PERSON = /^person-[0-9a-f]{8}$/u;
const CHANNEL = /^channel-[0-9a-f]{8}$/u;
const SAFE =
  /https:\/\/(?:github\.com\/org-[0-9a-f]{8}\/repo-[0-9a-f]{8}\/(?:(?:pull|issues)\/\d{1,6}|commit\/[0-9a-f]{12})|linear\.app\/ws-[0-9a-f]{8}\/issue\/[A-Z][A-Z0-9]*-\d{1,6})(?![\w/])|\b(?:person|channel|org|repo|ws|sha)-[0-9a-f]{8}\b|(?<![A-Za-z0-9])[A-Z][A-Z0-9]{1,9}-\d{1,6}(?!\d)|#\d{1,6}(?!\d)|\b\d{4}-\d{2}-\d{2}\b/gu;
const PLAIN_HOSTS = new Set(["github.com", "www.github.com", "linear.app"]);
const CUE =
  "password|passphrase|passwd|pwd|secret|token|api[ _-]?key|apikey|credentials?|creds";

const CHECKS: readonly (readonly [string, RegExp])[] = [
  ["url", /[a-z][a-z0-9+.-]*:\/\/\S|www\.\S|[^\s:/]+:[^\s@/]+@\S/iu],
  ["ip", /(?<![\d.])\d{1,3}(?:\.\d{1,3}){3}(?![\d.])/u],
  [
    "secret",
    /(?<![\p{L}\p{N}])[\w.-]*(?:passw|passphrase|pwd|secret|token|key|credential|creds|auth|session|cookie|signature)[\w.-]*["']?\s*(?:=>|[:=])\s*(?!\[redacted\])\S/iu,
  ],
  ["secret", /\b(?:basic|bearer)\s+(?!\[redacted\])\S*[\d=+/]/iu],
  ["email", /[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}/iu],
  [
    "slack-id",
    /<[@#!]|(?<![A-Za-z0-9])[A-Z](?=[A-Z0-9]*\d)[A-Z0-9]{8,}(?![A-Za-z0-9])/u,
  ],
  [
    "secret",
    /\b(?:[spr]k_(?:live|test)_|xox[abprs]-|gh[pousr]_|github_pat_|AKIA[0-9A-Z]{12}|eyJ[\w-]+\.[\w-]+\.)|-----BEGIN/u,
  ],
  [
    "secret",
    new RegExp(
      `\\b(?:${CUE})(?:\\s*[:=]\\s*|\\s+is\\s+)(?!\\[redacted\\])\\S`,
      "iu"
    ),
  ],
  [
    "secret",
    new RegExp(
      `\\b(?:${CUE})\\b[^\\n]{0,40}?(?<=[\\s:=(])["'\`“‘](?!\\[redacted\\])`,
      "iu"
    ),
  ],
  ["handle", /@(?!\[|here\b|channel\b|everyone\b)\S/iu],
  ["number", /(?![0-9])\p{Nd}/u],
  [
    "hex",
    /(?<![\w-])(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,}(?![\w-])|[0-9a-fA-F]{32,}/u,
  ],
];
const DOMAIN =
  /(?<![\w@.-])(?:[a-z0-9-]+\.)+(?:com|io|co|net|org|app|dev|ai|xyz|us|uk|de|fr|ca|au|me|ly|gg|tech|cloud|so)(?![\w-])(\/\S*)?/giu;
const DIGIT_RUN = /\p{Nd}(?:[ \t().+/-]{0,3}\p{Nd})*/gu;
const DIGIT = /\p{Nd}/gu;
const COLON_RUN = /(?<![\w:])[0-9a-f:]{3,}(?![\w:])/giu;
const HEX_DIGIT = /[0-9a-f]/iu;
const COLON = /:/gu;
const MIN_COLONS = 3;
const BACKSLASH_ESCAPE = /\\u([0-9a-f]{4})|\\(.)/gisu;
const REDACTED_VALUE = /\s*(?:=>|[:=])?\s*["'`“‘]?\[redacted\]["'`”’]?/giu;
const SECRET_CONTEXT =
  /(?:passw|passphrase|pwd|secret|token|credential|creds|api[ _-]?key|apikey|auth(?!or)|private[ _-]?key)[\s\S]{0,80}?(?:["`“”=]|(?<!\p{L})['‘’]|['‘’](?!\p{L})|:\S|(?=[\w+/-]{6,})[\w+/-]*?(?:[A-Za-z][\w+/-]*\d|\d[\w+/-]*[A-Za-z]))/iu;
const TOKEN = /[A-Za-z0-9_+=-]{16,}/gu;
const LETTER = /[A-Za-z]/u;
const NUMERAL = /\d/u;
const ANY_LETTER = /\p{L}/u;
const SEPARATORS = /[|/,·•()[\]{}]|\s[-–—]\s/u;
const CHANNEL_SEPARATORS = /[-_.]+/u;
const NON_WORD = /[^\p{L}\p{N}]+/u;
const WHITESPACE = /\s+/u;
const EDGES = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu;
const SPECIAL = /[.*+?^${}()|[\]\\]/gu;
const MIN_DIGITS = 7;
const MIN_LOWER_NAME = 5;

const bounded = (text: string, flags: string) =>
  new RegExp(
    `(?<![\\p{L}\\p{N}])${text.replace(SPECIAL, "\\$&")}(?![\\p{L}\\p{N}])`,
    flags
  );

const ours = (text: string) =>
  text
    .toLowerCase()
    .split(NON_WORD)
    .some((word) => OURS.has(word));

const wordMatchers = (word: string) => [
  bounded(`${word.charAt(0).toUpperCase()}${word.slice(1)}`, "u"),
  bounded(word.toUpperCase(), "u"),
  ...(word.length >= MIN_LOWER_NAME ? [bounded(word, "iu")] : []),
];

const nameMatchers = (names: readonly (string | null)[]) =>
  names.flatMap((name) =>
    (name ?? "").split(SEPARATORS).flatMap((part) => {
      const words = part
        .split(WHITESPACE)
        .map((word) => word.replace(EDGES, ""))
        .filter(
          (word) =>
            word.length >= 2 &&
            ANY_LETTER.test(word) &&
            !OURS.has(word.toLowerCase())
        );
      return [
        ...(words.length > 1 ? [bounded(words.join(" "), "iu")] : []),
        ...words.flatMap(wordMatchers),
      ];
    })
  );

const placeMatchers = (places: readonly (string | null)[]) =>
  places.flatMap((place) => {
    const trimmed = (place ?? "").trim();
    if (trimmed.length < 2 || ours(trimmed)) {
      return [];
    }
    const forms = trimmed.includes(".")
      ? [trimmed, trimmed.split(".")[0] ?? ""]
      : [trimmed, trimmed.replace(LEGAL_TAIL, "")];
    return forms
      .filter((form) => form.length >= 2)
      .map((form) => bounded(form, "iu"));
  });

const channelMatchers = (channels: readonly (string | null)[]) =>
  channels.flatMap((name) => {
    if (name === null || name.trim().length < 2 || ours(name)) {
      return [];
    }
    const parts = name
      .split(CHANNEL_SEPARATORS)
      .filter((part) => part !== "")
      .map((part) => part.replace(SPECIAL, "\\$&"));
    return [
      new RegExp(
        `(?<![\\p{L}\\p{N}])${parts.join("[^\\p{L}\\p{N}]*")}(?![\\p{L}\\p{N}])`,
        "iu"
      ),
    ];
  });

const unescaped = (text: string) =>
  text
    .normalize("NFKC")
    .replace(BACKSLASH_ESCAPE, (_, code: string | undefined, char: string) =>
      code === undefined ? char : String.fromCharCode(Number.parseInt(code, 16))
    )
    .normalize("NFKC");

const ipv6 = (text: string) =>
  [...text.matchAll(COLON_RUN)].some(
    ([run]) =>
      HEX_DIGIT.test(run) &&
      (run.includes("::") || (run.match(COLON)?.length ?? 0) >= MIN_COLONS)
  );

const longDigits = (text: string) =>
  [...text.matchAll(DIGIT_RUN)].some(
    ([run]) => (run.match(DIGIT)?.length ?? 0) >= MIN_DIGITS
  );

const keyLike = (text: string) =>
  [...text.matchAll(TOKEN)].some(
    ([token]) => NUMERAL.test(token) && LETTER.test(token)
  );

const unmaskedDomain = (text: string) =>
  [...text.matchAll(DOMAIN)].some(
    ([match, path]) =>
      path !== undefined || !PLAIN_HOSTS.has(match.toLowerCase())
  );

export const makeReleaseCheck = ({ channels, people, places }: Sensitive) => {
  const named: readonly (readonly [string, readonly RegExp[]])[] = [
    ["name", nameMatchers(people)],
    ["place", placeMatchers(places)],
    ["channel-name", channelMatchers(channels)],
  ];
  const checkOne = (text: string): string[] => {
    const masked = text.replace(SAFE, " ");
    return [
      ...(SECRET_CONTEXT.test(masked.replace(REDACTED_VALUE, " "))
        ? ["secret-context"]
        : []),
      ...CHECKS.flatMap(([category, pattern]) =>
        pattern.test(masked) ? [category] : []
      ),
      ...(unmaskedDomain(masked) ? ["domain"] : []),
      ...(longDigits(masked) ? ["number"] : []),
      ...(ipv6(masked) ? ["ip"] : []),
      ...(keyLike(masked) ? ["secret"] : []),
      ...named.flatMap(([category, patterns]) =>
        patterns.some((pattern) => pattern.test(masked)) ? [category] : []
      ),
    ];
  };
  return (text: string): string[] => [
    ...new Set([...checkOne(text), ...checkOne(unescaped(text))]),
  ];
};

export const releasable = (
  rows: readonly ExportRow[],
  sensitive: Sensitive
) => {
  const check = makeReleaseCheck(sensitive);
  const dropped: Record<string, number> = {};
  const kept = rows.filter(({ text }) => {
    const hits = new Set(check(text));
    for (const hit of hits) {
      dropped[hit] = (dropped[hit] ?? 0) + 1;
    }
    return hits.size === 0;
  });
  return { kept, dropped };
};

const decode = Schema.decodeUnknownEither(Schema.parseJson(ExportRow));

export const verifyExport = (content: string, sensitive: Sensitive) => {
  const check = makeReleaseCheck(sensitive);
  const shifted = (ts: string | null) =>
    ts === null || (isSlackTs(ts) && !sensitive.stamps.has(ts));
  const lines: Record<string, number> = {};
  for (const line of content.split("\n")) {
    if (line === "") {
      continue;
    }
    const row = decode(line);
    const problems = Either.isLeft(row)
      ? ["malformed"]
      : [
          ...(PERSON.test(row.right.author) ? [] : ["author"]),
          ...(CHANNEL.test(row.right.channel) ? [] : ["channel"]),
          ...(shifted(row.right.ts) && shifted(row.right.thread_ts)
            ? []
            : ["ts"]),
          ...check(row.right.text),
        ];
    for (const problem of new Set(problems)) {
      lines[problem] = (lines[problem] ?? 0) + 1;
    }
  }
  return lines;
};
