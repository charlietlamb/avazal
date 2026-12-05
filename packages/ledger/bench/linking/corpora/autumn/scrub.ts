import { createHmac } from "node:crypto";
import { createRedactor } from "../redact";
import {
  type Channel,
  channelTerms,
  companyTerms,
  customerTerms,
  type Person,
  patternOf,
  personTerms,
  type Term,
  termKey,
} from "./terms";
import {
  BROADCASTS,
  COMMON_WORDS,
  DELEGATED_TLDS,
  FILE_ENDINGS,
  LINK_HOSTS,
  SECRET_CUES,
  SECRET_WORDS,
  SENSITIVE_NAMES,
} from "./words";

export type { Person } from "./terms";

export interface ScrubInput {
  readonly channels: readonly Channel[];
  readonly companies: readonly (string | null)[];
  readonly people: readonly Person[];
  readonly salt: string;
}

type Hit = (to: string) => string;

interface Step {
  readonly apply: (text: string, hit: Hit) => string;
  readonly category: string;
}

const HASH_SHOWN = 8;
const COMMIT_SHOWN = 12;
const MIN_NUMBER_DIGITS = 7;
const YEAR_SECONDS = 365 * 24 * 60 * 60;
const OFFSET_YEARS = 4;

const PROTECTED =
  /https?:\/\/[^\s<>()[\]"'|]+|\[(?:url|email|number|ip|mac|domain|redacted|slack-link|slack-id|company|person|channel|group|stripe-id)\]|(?:person|channel|org|repo|ws|sha)-[0-9a-f]{8,12}|(?<![A-Za-z\d])[A-Z][A-Z\d]{1,9}-\d{1,6}(?!\d)|#\d{1,6}(?!\d)|\d{4}-\d{2}-\d{2}/gu;
const URL = /https?:\/\/[^\s<>()[\]"'|]+/giu;
const OTHER_SCHEME =
  /(?<![\w+.-])(?!https?:\/\/)[a-z][a-z0-9+.-]{1,20}:\/\/[^\s<>"'|]+/giu;
const TRAILING = /[.,;:!?]+$/u;
const GITHUB =
  /^https?:\/\/(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+)\/(pull|issues|commit)\/(\w+)/iu;
const LINEAR = /^https?:\/\/linear\.app\/([\w-]+)\/issue\/([A-Z][A-Z\d]*-\d+)/u;
const DIGITS_ONLY = /^\d+$/u;
const SLACK_HOST =
  /^https?:\/\/(?:[\w-]+\.)*slack(?:-files)?\.com(?:[/:?#]|$)/iu;
const SLACK_LINK_LABEL = /<(https?:[^|>\s]+)\|[^>]*>/gu;
const SLACK_USER = /<@([UW][A-Z0-9]+)(?:\|[^>]*)?>/gu;
const SLACK_CHANNEL = /<#([CG][A-Z0-9]+)(?:\|[^>]*)?>/gu;
const SLACK_GROUP = /<!subteam\^[A-Z0-9]+(?:\|[^>]*)?>/gu;
const BARE_USER =
  /(?<![A-Za-z0-9])[UW](?=[A-Z0-9]*\d)[A-Z0-9]{8,}(?![A-Za-z0-9])/giu;
const BARE_PLACE =
  /(?<![A-Za-z0-9])[A-TV-Z](?=[A-Z0-9]*\d)[A-Z0-9]{8,}(?![A-Za-z0-9])/giu;
const VENDOR_TOKEN =
  /(?<![A-Za-z0-9])(?:AIza|glpat-|glptt-|gldt-|whsec_|sk[_-]|pk_|rk_|xox[a-z]-|xapp-|gh[pousr]_|github_pat_|AKIA|ASIA|npm_|shp(?:at|ss|ca|pa)_|hf_|ya29\.|lin_api_|dop_v1_|SG\.|EAA)[A-Za-z0-9_\-./+=]{6,}/gu;
const FLAG_VALUE = /(?<![\w-])(-[pu])(?=[^\s[])\S+/gu;
const NEAR_CUE = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:${SECRET_WORDS})(?![\\p{L}\\p{N}])|(?<![\\w-])-(?:-pass\\w*|-user\\w*|[pu])(?![\\w-])`,
  "giu"
);
const IS_CUE = new RegExp(`^(?:${SECRET_WORDS}|-[pu]|--\\w+)$`, "iu");
const KEEP_NEAR =
  /^(?:\[[a-z-]+\]|(?:person|channel|org|repo|ws|sha)-[0-9a-f]{8,12}|https?:\/\/\S+)$/u;
const WORD_RUN = /\S+/gu;
const WORD_EDGES = /^[^\p{L}\p{N}[]+|[^\p{L}\p{N}\]]+$/gu;
const BEFORE_CUE = 4;
const AFTER_CUE = 8;
const LONG_LETTERS = /(?<![\p{L}\p{N}])\p{L}{21,}(?![\p{L}\p{N}])/gu;
const RUN = /[A-Za-z0-9+=]{16,}/gu;
const MIN_ENTROPY = 0.86;
const MAC =
  /(?<![\w:-])(?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2}(?![\w:-])|(?<![\w.])[0-9a-f]{4}\.[0-9a-f]{4}\.[0-9a-f]{4}(?![\w.])/giu;
const DOT =
  "(?:\\s*[([{]\\s*(?:dot|\\.)\\s*[)\\]}]\\s*|\\s+dot\\s+|\\s+\\.\\s+)";
const SPELLED_DOMAIN = new RegExp(
  `[\\p{L}\\p{N}-]+(?:${DOT}[\\p{L}\\p{N}-]+)+`,
  "giu"
);
const SPELLED_EMAIL = /\S+\s*[([{]\s*at\s*[)\]}]\s*\S+/giu;
const STRIPE_KEY = /\b[spr]k_(?:live|test)_[A-Za-z0-9]{8,}/gu;
const JWT = /\beyJ[\w-]{5,}\.[\w-]{5,}\.[\w-]{5,}/gu;
const UUID =
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/giu;
const QUOTED =
  "\"[^\"]{0,400}\"|“[^”]{0,400}”|`[^`]{0,400}`|'(?:[^']|'(?=\\p{L})){0,400}'|‘(?:[^’]|’(?=\\p{L})){0,400}’|[\"“`'‘][^\\n]*";
const CLAUSE = "[^\\n]*?(?=[.,;!?](?:\\s|$)|\\n|$)";
const ASSIGNED_SECRET = new RegExp(
  `\\b(${SECRET_CUES})(\\s*[:=]\\s*|\\s+is\\s+)(?!\\[redacted\\])(?:${QUOTED}|\\S${CLAUSE})`,
  "giu"
);
const ASSIGNED_NAME = new RegExp(
  `((?<![\\p{L}\\p{N}])["']?[\\w.-]*?(?:${SENSITIVE_NAMES})[\\w.-]*["']?\\s*(?:=>|[:=])\\s*)(?!\\[redacted\\])(?:${QUOTED}|\\S${CLAUSE})`,
  "giu"
);
const AUTH_HEADER =
  /\b(Basic|Bearer)\s+(?=[A-Za-z0-9._~+/=-]*[\d=+/])[A-Za-z0-9._~+/=-]{6,}/giu;
const CUE_QUOTED = new RegExp(
  `(\\b(?:${SECRET_CUES})\\b[^\\n]{0,40}?(?<=[\\s:=(]))(?!["“\`'‘]\\[redacted\\])(?:${QUOTED})`,
  "giu"
);
const MAX_QUOTE_PASSES = 8;
const KEY_LIKE = /[A-Za-z0-9_+=/-]{16,}/gu;
const LETTER = /[A-Za-z]/u;
const PSEUDONYM_TOKEN = /^(?:person|channel|org|repo|ws|sha)-[0-9a-f]{8,12}$/u;
const IP =
  /(?<![\d.])\d{1,3}(?:\s*\.\s*\d{1,3}){3}(?![\d.])|(?<![\d.])(?:10|127|169|172|192)\.\d{1,3}\.\d{1,3}(?![\d.])/gu;
const SHORT_SLACK_ID =
  /(?<![A-Za-z0-9])[A-Z](?=[A-Z0-9]*\d)[A-Z0-9]{6,7}(?![A-Za-z0-9])/gu;
const IPV6 =
  /(?<![\w:])(?:(?:[0-9a-f]{1,4}:){3,7}[0-9a-f]{1,4}|(?:[0-9a-f]{1,4}:){1,7}:(?:[0-9a-f]{1,4}(?::[0-9a-f]{1,4}){0,6})?)(?![\w:])/giu;
const ESCAPE = /\\(u[0-9a-fA-F]{4}|["'\\/bfnrt])/gu;
const ESCAPED: Readonly<Record<string, string>> = {
  b: "",
  f: "",
  n: "\n",
  r: "",
  t: "\t",
};
const LONG_HEX = /\b[0-9a-f]{32,}\b/giu;
const STRIPE_ID =
  /\b(?:cus|sub|pi|ch|in|acct|price|prod|evt|pm|seti|si|py|re|txn|ii|il|cs|po|tr)_(?=[A-Za-z]*\d)[A-Za-z0-9]{8,}\b/gu;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/gu;
const BARE_DOMAIN =
  /(?<![\w@.-])(?:\/\/)?(?:[\p{L}\p{N}_-]+\.)+(\p{L}[\p{L}\p{N}-]{1,62})(?![\p{L}\p{N}_-])(\/[^\s<>()[\]"'|]*)?/giu;
const REPO_REF = /(?<![\w./-])([A-Za-z0-9][\w.-]*)\/([\w.-]+)#(\d+)\b/gu;
const PSEUDONYMOUS_OWNER = /^org-[0-9a-f]{8}$/u;
const SHORT_SHA =
  /(?<![\w-])(?:(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,31}|[a-f]{10,31}|[A-F]{10,31})(?![\w-])/gu;
const NUMBER = /\+?\p{Nd}(?:[ \t().+/-]{0,3}\p{Nd})*/gu;
const DIGIT = /\p{Nd}/gu;
const HANDLE = /@(?!person-|channel-)(\p{L}[\p{L}\p{N}._-]{1,30})/gu;
const GREETED =
  /(?<=\b(?:[Hh]i|[Hh]ey|[Hh]ello|[Tt]hanks|[Tt]hx|[Tt]y|cc|CC|[Pp]ing)\s+)(\p{Lu}\p{Ll}+)(?![\p{L}\p{N}])/gu;
const HAS_DIGIT = /\d/u;
const PATH_END = /[/\\]$/u;
const HIDDEN =
  /[\p{Cf}\u115F\u1160\u2800\u3164\uFFA0]|\u034F|[\uFE00-\uFE0F]/gu;
const ASCII_OF: Readonly<Record<string, string>> = {
  ...Object.fromEntries([..."·•․‧∙⋅⸱⸳。・｡･܁܂٫꘎"].map((char) => [char, "."])),
  ...Object.fromEntries([..."։∶꞉︓"].map((char) => [char, ":"])),
  ...Object.fromEntries([..."⁄∕⧸"].map((char) => [char, "/"])),
  ...Object.fromEntries([..."‐‑‒–⁃−"].map((char) => [char, "-"])),
  "꞊": "=",
};
const LOOKALIKE = new RegExp(`[${Object.keys(ASCII_OF).join("")}]`, "gu");

const normalised = (text: string) =>
  text
    .normalize("NFKC")
    .replace(ESCAPE, (_, code: string) =>
      code.length > 1
        ? String.fromCharCode(Number.parseInt(code.slice(1), 16))
        : (ESCAPED[code] ?? code)
    )
    .normalize("NFKC")
    .replace(HIDDEN, "")
    .replace(LOOKALIKE, (char) => ASCII_OF[char] ?? char);

const isFileName = (before: string, ending: string) =>
  PATH_END.test(before) &&
  FILE_ENDINGS.has(ending) &&
  !DELEGATED_TLDS.has(ending);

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

const isKeyLike = (token: string) =>
  !PSEUDONYM_TOKEN.test(token) &&
  ((HAS_DIGIT.test(token) && LETTER.test(token)) ||
    [...token.matchAll(RUN)].some(([run]) => entropy(run) >= MIN_ENTROPY));

const redactWord = (word: string, hit: Hit) => {
  const core = word.replace(WORD_EDGES, "");
  return core === "" ||
    KEEP_NEAR.test(core) ||
    IS_CUE.test(core) ||
    COMMON_WORDS.has(core.toLowerCase())
    ? word
    : word.replace(core, hit("[redacted]"));
};

const redactNearCues = (text: string, hit: Hit) => {
  const cues = [...text.matchAll(NEAR_CUE)];
  if (cues.length === 0) {
    return text;
  }
  const words = [...text.matchAll(WORD_RUN)];
  const near = new Set<number>();
  for (const { 0: cue, index } of cues) {
    const first = words.findIndex(
      (word) => word.index + word[0].length > index
    );
    const last = words.findLastIndex((word) => word.index < index + cue.length);
    for (let at = first - BEFORE_CUE; at <= last + AFTER_CUE; at++) {
      if (at < first || at > last) {
        near.add(at);
      }
    }
  }
  let out = "";
  let at = 0;
  for (const [position, word] of words.entries()) {
    out += text.slice(at, word.index);
    out += near.has(position) ? redactWord(word[0], hit) : word[0];
    at = word.index + word[0].length;
  }
  return out + text.slice(at);
};

const redactQuoted = (text: string, hit: Hit) => {
  let current = text;
  for (let pass = 0; pass < MAX_QUOTE_PASSES; pass++) {
    const next = current.replace(
      CUE_QUOTED,
      (_, before: string) => `${before}"${hit("[redacted]")}"`
    );
    if (next === current) {
      return next;
    }
    current = next;
  }
  return current;
};

const outsideProtected = (text: string, change: (free: string) => string) => {
  let out = "";
  let at = 0;
  for (const match of text.matchAll(PROTECTED)) {
    out += change(text.slice(at, match.index)) + match[0];
    at = match.index + match[0].length;
  }
  return out + change(text.slice(at));
};

const free = (
  category: string,
  change: (text: string, hit: Hit) => string
) => ({
  category,
  apply: (text: string, hit: Hit) =>
    outsideProtected(text, (part) => change(part, hit)),
});

const rulesStep = (
  category: string,
  rules: readonly (readonly [Term, string])[]
): Step => {
  const compiled = [
    ...new Map(
      rules.map(([term, to]) => [termKey(term), [term, to] as const])
    ).values(),
  ]
    .toSorted(([a], [b]) => b.text.length - a.text.length)
    .map(([term, to]) => [patternOf(term), to] as const);
  return free(category, (text, hit) =>
    compiled.reduce(
      (current, [pattern, to]) => current.replace(pattern, () => hit(to)),
      text
    )
  );
};

export const makeScrubber = ({
  channels,
  companies,
  people,
  salt,
}: ScrubInput) => {
  if (salt.trim() === "") {
    throw new Error("pseudonym salt is empty");
  }
  const digest = (value: string) =>
    createHmac("sha256", salt).update(value).digest("hex");
  const hash = (value: string, shown = HASH_SHOWN) =>
    digest(value).slice(0, shown);
  const pseudonymOf = (id: string) => `person-${hash(id)}`;
  const channelOf = (id: string) => `channel-${hash(`channel:${id}`)}`;
  const ownerOf = (owner: string) =>
    `org-${hash(`github:${owner.toLowerCase()}`)}`;
  const repoOf = (owner: string, repo: string) =>
    `repo-${hash(`github:${owner.toLowerCase()}/${repo.toLowerCase()}`)}`;
  const shaOf = (sha: string) => `sha-${hash(`sha:${sha.toLowerCase()}`)}`;
  const timeOffsetSeconds =
    YEAR_SECONDS +
    (Number.parseInt(hash("time-offset"), 16) % (OFFSET_YEARS * YEAR_SECONDS));
  const selected = new Map(channels.map((channel) => [channel.id, channel]));
  const redactor = createRedactor();

  const linkOf = (url: string) => {
    const github = GITHUB.exec(url);
    if (github !== null) {
      const [, owner = "", repo = "", kind = "", id = ""] = github;
      const lowerKind = kind.toLowerCase();
      if (lowerKind === "commit") {
        return `https://github.com/${ownerOf(owner)}/${repoOf(owner, repo)}/commit/${hash(`sha:${id.toLowerCase()}`, COMMIT_SHOWN)}`;
      }
      return DIGITS_ONLY.test(id)
        ? `https://github.com/${ownerOf(owner)}/${repoOf(owner, repo)}/${lowerKind}/${id}`
        : "[url]";
    }
    const linear = LINEAR.exec(url);
    if (linear !== null) {
      return `https://linear.app/ws-${hash(`linear:${(linear[1] ?? "").toLowerCase()}`)}/issue/${linear[2]}`;
    }
    return SLACK_HOST.test(url) ? "[slack-link]" : "[url]";
  };

  const steps: readonly Step[] = [
    {
      category: "slack-markup",
      apply: (text, hit) =>
        text
          .replace(SLACK_LINK_LABEL, (_, url: string) => url)
          .replace(SLACK_USER, (_, id: string) => hit(`@${pseudonymOf(id)}`))
          .replace(SLACK_CHANNEL, (_, id: string) =>
            hit(selected.has(id) ? `#${channelOf(id)}` : "#[channel]")
          )
          .replace(SLACK_GROUP, () => hit("@[group]")),
    },
    {
      category: "url",
      apply: (text, hit) =>
        text
          .replace(OTHER_SCHEME, () => hit("[url]"))
          .replace(URL, (match) => {
            const url = match.replace(TRAILING, "");
            return hit(linkOf(url)) + match.slice(url.length);
          }),
    },
    {
      category: "secret",
      apply: (text, hit) =>
        redactQuoted(
          text
            .replace(VENDOR_TOKEN, () => hit("[redacted]"))
            .replace(
              FLAG_VALUE,
              (_, flag: string) => `${flag}${hit("[redacted]")}`
            )
            .replace(STRIPE_KEY, () => hit("[redacted]"))
            .replace(JWT, () => hit("[redacted]"))
            .replace(UUID, () => hit("[redacted]"))
            .replace(
              AUTH_HEADER,
              (_, scheme: string) => `${scheme} ${hit("[redacted]")}`
            )
            .replace(
              ASSIGNED_NAME,
              (_, name: string) => `${name}${hit("[redacted]")}`
            )
            .replace(
              ASSIGNED_SECRET,
              (_, cue: string, separator: string) =>
                `${cue}${separator}${hit("[redacted]")}`
            ),
          hit
        )
          .replace(STRIPE_ID, () => hit("[stripe-id]"))
          .replace(LONG_HEX, () => hit("[redacted]")),
    },
    free("secret", (text, hit) =>
      redactNearCues(
        text
          .replace(KEY_LIKE, (token) =>
            isKeyLike(token) ? hit("[redacted]") : token
          )
          .replace(LONG_LETTERS, () => hit("[redacted]")),
        hit
      )
    ),
    {
      category: "email",
      apply: (text, hit) =>
        redactor
          .redact(text)
          .replace(EMAIL, () => hit("[email]"))
          .replace(SPELLED_DOMAIN, () => hit("[domain]"))
          .replace(SPELLED_EMAIL, () => hit("[email]")),
    },
    free("domain", (text, hit) =>
      text.replace(
        BARE_DOMAIN,
        (
          match,
          ending: string,
          path: string | undefined,
          at: number,
          whole: string
        ) =>
          LINK_HOSTS.has(match.toLowerCase()) ||
          (path === undefined &&
            isFileName(whole.slice(0, at), ending.toLowerCase()))
            ? match
            : hit("[domain]")
      )
    ),
    {
      category: "repo-ref",
      apply: (text, hit) =>
        text.replace(
          REPO_REF,
          (match, owner: string, repo: string, id: string) =>
            PSEUDONYMOUS_OWNER.test(owner)
              ? match
              : hit(`${ownerOf(owner)}/${repoOf(owner, repo)}#${id}`)
        ),
    },
    free("number", (text, hit) => text.replace(MAC, () => hit("[mac]"))),
    free("sha", (text, hit) =>
      text.replace(SHORT_SHA, (sha) => hit(shaOf(sha)))
    ),
    free("slack-id", (text, hit) =>
      text
        .replace(BARE_USER, (id) => hit(pseudonymOf(id.toUpperCase())))
        .replace(BARE_PLACE, (id) =>
          hit(
            selected.has(id.toUpperCase())
              ? channelOf(id.toUpperCase())
              : "[slack-id]"
          )
        )
        .replace(SHORT_SLACK_ID, () => hit("[slack-id]"))
    ),
    free("number", (text, hit) =>
      text
        .replace(IPV6, () => hit("[ip]"))
        .replace(IP, () => hit("[ip]"))
        .replace(NUMBER, (match) =>
          (match.match(DIGIT)?.length ?? 0) >= MIN_NUMBER_DIGITS
            ? hit("[number]")
            : match
        )
    ),
    rulesStep(
      "channel-name",
      channels.flatMap((channel) =>
        channelTerms(channel).map(
          (term) =>
            [
              term,
              term.text.startsWith("#")
                ? `#${channelOf(channel.id)}`
                : channelOf(channel.id),
            ] as const
        )
      )
    ),
    rulesStep(
      "name",
      people
        .filter(({ kind }) => kind === "person")
        .flatMap((person) =>
          personTerms(person).map(
            (term) => [term, pseudonymOf(person.id)] as const
          )
        )
    ),
    rulesStep("company", [
      ...companies.flatMap((company) =>
        company === null
          ? []
          : companyTerms(company).map((term) => [term, "[company]"] as const)
      ),
      ...channels.flatMap((channel) =>
        customerTerms(channel).map((term) => [term, "[company]"] as const)
      ),
    ]),
    free("unresolved-person", (text, hit) =>
      text
        .replace(HANDLE, (match, handle: string) =>
          BROADCASTS.has(handle.toLowerCase()) ? match : hit("@[person]")
        )
        .replace(GREETED, (name: string) =>
          COMMON_WORDS.has(name.toLowerCase()) ? name : hit("[person]")
        )
    ),
  ];

  const counts: Record<string, number> = {};
  const counter =
    (category: string): Hit =>
    (to) => {
      counts[category] = (counts[category] ?? 0) + 1;
      return to;
    };

  const scrub = (text: string) =>
    steps.reduce((current, step) => {
      const before = redactor.count();
      const next = step.apply(current, counter(step.category));
      const redacted = redactor.count() - before;
      if (redacted > 0) {
        counts[step.category] = (counts[step.category] ?? 0) + redacted;
      }
      return next;
    }, normalised(text));

  return {
    channelOf,
    pseudonymOf,
    scrub,
    timeOffsetSeconds,
    redactions: () => ({ ...counts }),
  };
};

export type Scrubber = ReturnType<typeof makeScrubber>;
