import type { Inline, RichText } from "@avazal/schema/chat/messages/rich-text";

const FIRST_LOWER = /^\p{Ll}/u;
const NON_WORD = /[^\p{L}\p{N}]+/gu;
const MARKS = /\p{M}/gu;

export const fold = (text: string): readonly string[] =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .normalize("NFD")
    .replace(MARKS, "")
    .normalize("NFC")
    .replace(NON_WORD, " ")
    .split(" ")
    .filter((word) => word !== "");

export type Random = () => number;

const MODULUS = 2_147_483_647;
const MULTIPLIER = 48_271;

export const seeded = (seed: number): Random => {
  let state = (seed % (MODULUS - 1)) + 1;
  return () => {
    state = (state * MULTIPLIER) % MODULUS;
    return (state - 1) / (MODULUS - 1);
  };
};

export const pick = <A>(random: Random, values: readonly A[]): A => {
  const value = values[Math.floor(random() * values.length)];
  if (value === undefined) {
    throw new Error("pick from an empty list");
  }
  return value;
};

const COMMON = [
  "the",
  "and",
  "for",
  "with",
  "team",
  "update",
  "today",
  "please",
  "review",
  "meeting",
  "release",
  "deploy",
  "customer",
  "report",
  "check",
  "thanks",
  "ready",
  "next",
  "week",
  "plan",
];

const TOPICAL = [
  "harbor",
  "budget",
  "invoice",
  "roadmap",
  "migration",
  "latency",
  "dashboard",
  "onboarding",
  "contract",
  "renewal",
  "pipeline",
  "sprint",
  "backlog",
  "outage",
  "incident",
  "rollback",
  "database",
  "schema",
  "payroll",
  "forecast",
  "quarterly",
  "hiring",
  "interview",
  "design",
  "prototype",
  "feedback",
  "security",
  "audit",
  "compliance",
  "vendor",
  "shipping",
  "warehouse",
  "pricing",
  "discount",
  "analytics",
  "retention",
  "churn",
  "support",
  "ticket",
  "escalation",
  "standup",
  "retro",
  "demo",
  "launch",
  "beta",
  "staging",
  "production",
  "monitoring",
  "alerting",
  "harbormaster",
];

const ACCENTED = [
  "café",
  "naïve",
  "résumé",
  "Zürich",
  "São",
  "Paulo",
  "crème",
  "brûlée",
  "façade",
  "jalapeño",
  "Ångström",
  "Łódź",
  "Dvořák",
  "Málaga",
  "Gödel",
  "coöperate",
  "piñata",
  "über",
  "Ｈａｒｂｏｒ",
  "ﬁnance",
];

const COMPOUND = [
  "follow-up",
  "e-mail",
  "co-op",
  "state-of-the-art",
  "re-run",
  "sign-off",
  "long-term",
  "x-ray",
  "maya.lin@acme.com",
  "bob+ops@northwind.io",
  "j.doe@example.org",
  "v1.2.3",
  "Q3",
  "2024",
  "10:30",
  "3.14",
  "#42",
  "50%",
  "don't",
  "O'Brien",
];

const LINKS = [
  "https://docs.acme.com/start",
  "https://github.com/acme/harbor/pull/42",
  "http://status.northwind.io/incidents?id=7",
  "https://example.org/a-b_c",
  "https://wiki.acme.com/Payroll_FAQ#q3",
];

const SYLLABLES = [
  "zor",
  "vex",
  "qui",
  "llon",
  "tra",
  "mok",
  "pel",
  "dun",
  "rix",
  "ova",
  "ski",
  "bel",
];

const RARE = SYLLABLES.flatMap((first) =>
  SYLLABLES.filter((second) => second !== first).map(
    (second) => `${first}${second}`
  )
);

const PUNCTUATION = ["", "", "", "", ",", ".", "!", "?", ";", ":", ")", "…"];

const cased = (random: Random, word: string) => {
  const roll = random();
  if (roll < 0.08) {
    return word.toUpperCase();
  }
  if (roll < 0.25) {
    return `${word.charAt(0).toUpperCase()}${word.slice(1)}`;
  }
  return word;
};

const word = (random: Random): string => {
  const roll = random();
  if (roll < 0.45) {
    return cased(random, pick(random, COMMON));
  }
  if (roll < 0.8) {
    return cased(random, pick(random, TOPICAL));
  }
  if (roll < 0.88) {
    return pick(random, RARE);
  }
  if (roll < 0.95) {
    return cased(random, pick(random, ACCENTED));
  }
  return pick(random, COMPOUND);
};

const sentence = (random: Random, length: number) =>
  Array.from({ length }, () => `${word(random)}${pick(random, PUNCTUATION)}`)
    .join(" ")
    .replace(FIRST_LOWER, (first) => first.toUpperCase());

export interface CorpusMessage {
  readonly author: string;
  readonly content: RichText;
  readonly conversation: string;
  readonly externalId: string;
  readonly hasLink: boolean;
  readonly sentAt: Date;
  readonly text: string;
}

const linked = (
  random: Random,
  before: string,
  after: string
): { readonly inlines: readonly Inline[]; readonly text: string } => {
  const url = pick(random, LINKS);
  if (random() < 0.3) {
    const label = sentence(random, 2);
    return {
      inlines: [
        { _tag: "Text", text: `${before} ` },
        { _tag: "Link", url, text: label },
        { _tag: "Text", text: ` ${after}` },
      ],
      text: `${before} ${label} ${after}`,
    };
  }
  const text = `${before} (${url}) ${after}`;
  return { inlines: [{ _tag: "Text", text }], text };
};

export const CHANNELS = [
  "C0ENG",
  "C0SALES",
  "C0OPS",
  "C0DESIGN",
  "C0SUPPORT",
  "G0LEADS",
];
export const DIRECT = ["D0MAYA", "D0BOB"];
export const AUTHORS = [
  "U0ME",
  "U0MAYA",
  "U0BOB",
  "U0ANA",
  "U0LEO",
  "U0KAI",
  "U0IVY",
  "U0ZOE",
];

const START = Date.parse("2025-01-01T00:00:00Z");

export const corpusMessages = (random: Random, count: number) => {
  const messages: CorpusMessage[] = [];
  let at = START;
  for (let index = 0; index < count; index += 1) {
    at += 60_000 + Math.floor(random() * 3_600_000);
    const before = sentence(random, 3 + Math.floor(random() * 14));
    const after = sentence(random, Math.floor(random() * 6));
    const withLink = random() < 0.12;
    const body = withLink
      ? linked(random, before, after)
      : {
          inlines: [{ _tag: "Text" as const, text: `${before} ${after}` }],
          text: `${before} ${after}`,
        };
    messages.push({
      externalId: `${1_735_689_600 + index}.${String(index).padStart(6, "0")}`,
      conversation: pick(random, [...CHANNELS, ...CHANNELS, ...DIRECT]),
      author: pick(random, AUTHORS),
      sentAt: new Date(at),
      text: body.text,
      hasLink: withLink,
      content: { blocks: [{ _tag: "Section", inlines: body.inlines }] },
    });
  }
  return messages;
};
