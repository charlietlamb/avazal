import { Either, Schema } from "effect";
import { ExportRow, isSlackTs } from "./row";

export interface Sensitive {
  readonly channels: readonly (string | null)[];
  readonly people: readonly (string | null)[];
  readonly places: readonly (string | null)[];
  readonly stamps: ReadonlySet<string>;
}

const WHITESPACE = /\s+/u;
const OURS = new Set(["autumn", "avazal", "useautumn"]);
const NOT_HOSTS = new Set(
  `ts tsx js jsx mjs cjs json jsonc mdx yml yaml toml lockb txt sql css scss html htm env csv tsv
  svg png jpg jpeg gif webp pdf java cpp hpp exs vue svelte proto graphql gql gz tgz dmg exe ipynb
  sqlite wasm ttf woff woff2 ini cfg patch diff`.split(WHITESPACE)
);
const LEGAL_TAIL =
  /\s+(?:inc|llc|ltd|corp|corporation|co|gmbh|limited|plc)\.?$/iu;
const PERSON = /^person-[0-9a-f]{8}$/u;
const CHANNEL = /^channel-[0-9a-f]{8}$/u;
const SAFE =
  /https:\/\/(?:github\.com\/org-[0-9a-f]{8}\/repo-[0-9a-f]{8}\/(?:(?:pull|issues)\/\d{1,6}|commit\/[0-9a-f]{12})|linear\.app\/ws-[0-9a-f]{8}\/issue\/[A-Z][A-Z0-9]*-\d{1,6})(?![\w/])|\b(?:person|channel|org|repo|ws|sha)-[0-9a-f]{8}\b|(?<![A-Za-z0-9])[A-Z][A-Z0-9]{1,9}-\d{1,6}(?!\d)|#\d{1,6}(?!\d)|\b\d{4}-\d{2}-\d{2}\b/gu;
const PLAIN_HOSTS = new Set(["github.com", "www.github.com", "linear.app"]);

export const SECRET_WORD =
  /(?<![\p{L}\p{N}])(?:pass(?:w\p{L}*|codes?|phrases?)|pwds?|pw|otps?|totp|2fa|mfa|pins?|secrets?|tokens?|credentials?|creds|(?:api|ssh|access|secret|signing|deploy|master|encryption|license|private)[ _-]?keys?|apikeys?|auth(?!or)\p{L}*|log[ -]?ins?|sign[ -]?ins?|(?:recovery|seed|backup)[ _-]?(?:phrases?|codes?|words?|keys?)|mnemonics?|(?:db|login|user|admin|root|wifi|ssh|sudo|account|vpn)[ _-]?pass(?:es)?)(?![\p{L}\p{N}])|(?<![\w-])-(?:-pass\w*|-user\w*|[pu])/iu;

const CHECKS: readonly (readonly [string, RegExp])[] = [
  ["secret-context", SECRET_WORD],
  ["url", /[a-z][a-z0-9+.-]*:\/\/\S|www\.\S|[^\s:/]+:[^\s@/]+@\S|\/\/\S/iu],
  ["ip", /(?<![\d.])\d{1,3}(?:\.\d{1,3}){3}(?![\d.])/u],
  ["mac", /(?<![\w:-])(?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2}(?![\w:-])/iu],
  [
    "secret",
    /(?<![\p{L}\p{N}])[\w.-]*(?:passw|passphrase|pwd|secret|token|key|credential|creds|auth|session|cookie|signature)[\w.-]*["']?\s*(?:=>|[:=])\s*(?!\[redacted\])\S/iu,
  ],
  ["secret", /\b(?:basic|bearer)\s+(?!\[redacted\])\S*[\d=+/]/iu],
  [
    "secret",
    /(?<![A-Za-z0-9])(?:AIza|glpat-|glptt-|gldt-|whsec_|sk[_-]|pk_|rk_|xox[a-z]-|xapp-|gh[pousr]_|github_pat_|AKIA|ASIA|npm_|shp(?:at|ss|ca|pa)_|hf_|ya29\.|lin_api_|dop_v1_|SG\.|AC[0-9a-f]{8}|EAA)[A-Za-z0-9_\-./+=]{6,}|-----BEGIN|\beyJ[\w-]+\.[\w-]+\./u,
  ],
  ["email", /[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}/iu],
  [
    "email",
    /[([{]\s*(?:at|dot)\s*[)\]}]|(?<![\p{L}\p{N}])dot\s+[a-z]{2,24}(?![\p{L}\p{N}])/iu,
  ],
  [
    "slack-id",
    /<[@#!]|(?<![A-Za-z0-9])[A-Z](?=[A-Z0-9]*\d)[A-Z0-9]{8,}(?![A-Za-z0-9])/iu,
  ],
  ["handle", /@(?!\[|here\b|channel\b|everyone\b)\S/iu],
  ["number", /(?![0-9])\p{Nd}/u],
  [
    "hex",
    /(?<![\w-])(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,}(?![\w-])|[0-9a-f]{32,}|(?<![\p{L}\p{N}])[a-f]{10,}(?![\p{L}\p{N}])/iu,
  ],
];
const HOST =
  /(?<![\w@.-])(?:[\p{L}\p{N}-]+\.)+([\p{L}]{2,24})(?![\p{L}\p{N}_-])(\/\S*)?/giu;
const DIGIT_RUN = /\p{Nd}(?:[ \t().+/-]{0,3}\p{Nd})*/gu;
const DIGIT = /\p{Nd}/gu;
const COLON_RUN = /(?<![\w:])[0-9a-f:]{3,}(?![\w:])/giu;
const HEX_DIGIT = /[0-9a-f]/iu;
const COLON = /:/gu;
const MIN_COLONS = 3;
const BACKSLASH_ESCAPE = /\\u([0-9a-f]{4})|\\(.)/gisu;
const MARKS = /\p{M}/gu;
const TOKEN = /[A-Za-z0-9_+=/-]{16,}/gu;
const RUN = /[A-Za-z0-9+=]{16,}/gu;
const LONG_LETTERS = /\p{L}{21,}/u;
const MIN_ENTROPY = 0.86;
const LETTER = /[A-Za-z]/u;
const NUMERAL = /\d/u;
const ANY_LETTER = /\p{L}/u;
const SEPARATORS = /[|/,·•()[\]{}]|\s[-–—]\s/u;
const NON_WORD = /[^\p{L}\p{N}]+/u;
const EDGES = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu;
const SPECIAL = /[.*+?^${}()|[\]\\]/gu;
const SUFFIX = "(?:['’]?s|es)?";
const MIN_DIGITS = 7;
const MIN_LOWER_NAME = 5;
const MIN_PREFIX = 4;

const folded = (text: string) =>
  text.normalize("NFKD").replace(MARKS, "").normalize("NFKC");

const escapeRegex = (text: string) => text.replace(SPECIAL, "\\$&");

const bounded = (text: string, flags: string, tail = "") =>
  new RegExp(
    `(?<![\\p{L}\\p{N}])${escapeRegex(text)}${tail}(?![\\p{L}\\p{N}])`,
    flags
  );

const wordMatchers = (word: string) => [
  bounded(`${word.charAt(0).toUpperCase()}${word.slice(1)}`, "u", SUFFIX),
  bounded(word.toUpperCase(), "u", SUFFIX),
  ...(word.length >= MIN_LOWER_NAME ? [bounded(word, "iu", SUFFIX)] : []),
];

const partsOf = (text: string) =>
  folded(text)
    .split(NON_WORD)
    .filter((part) => part !== "");

const joined = (parts: readonly string[], open = false) =>
  parts.join("").length < 2
    ? []
    : [
        new RegExp(
          `(?<![\\p{L}\\p{N}])${parts.map(escapeRegex).join("[^\\p{L}\\p{N}]*")}${open ? "" : `${SUFFIX}(?![\\p{L}\\p{N}])`}`,
          "iu"
        ),
      ];

const loose = (text: string, open = false) => joined(partsOf(text), open);

const handles = (words: readonly string[]) => {
  const [first = "", ...rest] = words;
  const last = rest.at(-1) ?? "";
  return last === ""
    ? []
    : [
        bounded(`${first}${last.charAt(0)}`, "iu", SUFFIX),
        bounded(`${first.charAt(0)}${last}`, "iu", SUFFIX),
        ...joined([...words].reverse()),
      ];
};

const nameMatchers = (names: readonly (string | null)[]) =>
  names.flatMap((raw) => {
    const name = folded(raw ?? "");
    const parts = partsOf(name);
    return [
      ...(parts.length > 1 ? joined(parts) : []),
      ...nameWordMatchers(name),
    ];
  });

const nameWordMatchers = (name: string) =>
  name.split(SEPARATORS).flatMap((part) => {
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
      ...(words.length > 1 ? [bounded(words.join(" "), "iu", SUFFIX)] : []),
      ...(words.length > 1 ? handles(words) : []),
      ...words.flatMap(wordMatchers),
    ];
  });

const placeMatchers = (places: readonly (string | null)[]) =>
  places.flatMap((raw) => {
    const place = folded(raw ?? "").trim();
    const shorter: string[] = [];
    if (place.includes(".")) {
      shorter.push(place.split(".")[0] ?? "");
    } else {
      for (
        let rest = place.replace(LEGAL_TAIL, "");
        rest !== (shorter.at(-1) ?? place);
        rest = rest.replace(LEGAL_TAIL, "")
      ) {
        shorter.push(rest);
      }
    }
    return [
      ...loose(place, true),
      ...shorter
        .filter((form) => !OURS.has(form.toLowerCase()))
        .flatMap((form) => loose(form, form.length >= MIN_PREFIX)),
    ];
  });

const channelMatchers = (channels: readonly (string | null)[]) =>
  channels.flatMap((name) => loose(name ?? ""));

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

const entropy = (run: string) => {
  const counts = new Map<string, number>();
  for (const char of run) {
    counts.set(char, (counts.get(char) ?? 0) + 1);
  }
  let bits = 0;
  for (const count of counts.values()) {
    const share = count / run.length;
    bits -= share * Math.log2(share);
  }
  return bits / Math.log2(run.length);
};

const opaque = (text: string) =>
  LONG_LETTERS.test(text) ||
  [...text.matchAll(TOKEN)].some(
    ([token]) => NUMERAL.test(token) && LETTER.test(token)
  ) ||
  [...text.matchAll(RUN)].some(([run]) => entropy(run) >= MIN_ENTROPY);

const unmaskedHost = (text: string) =>
  [...text.matchAll(HOST)].some(
    ([match, ending = "", path]) =>
      path !== undefined ||
      !(
        PLAIN_HOSTS.has(match.toLowerCase()) ||
        NOT_HOSTS.has(ending.toLowerCase())
      )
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
      ...CHECKS.flatMap(([category, pattern]) =>
        pattern.test(masked) ? [category] : []
      ),
      ...(unmaskedHost(masked) ? ["domain"] : []),
      ...(longDigits(masked) ? ["number"] : []),
      ...(ipv6(masked) ? ["ip"] : []),
      ...(opaque(masked) ? ["secret"] : []),
      ...named.flatMap(([category, patterns]) =>
        patterns.some((pattern) => pattern.test(masked)) ? [category] : []
      ),
    ];
  };
  return (text: string): string[] => {
    const plain = unescaped(text);
    return [
      ...new Set([
        ...checkOne(text),
        ...checkOne(plain),
        ...checkOne(folded(plain)),
      ]),
    ];
  };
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
