import type { Draft } from "@avazal/schema/mail-ai";
import { Either, Schema } from "effect";

export const DraftRule = Schema.Literal(
  "signature",
  "contact_block",
  "unknown_link",
  "unknown_number"
);
export type DraftRule = typeof DraftRule.Type;

export class DraftRejected extends Schema.TaggedError<DraftRejected>()(
  "DraftRejected",
  { rule: DraftRule }
) {}

export const RULE_FEEDBACK: Readonly<Record<DraftRule, string>> = {
  signature:
    "it repeated the owner's email signature. End with at most a short sign-off and first name",
  contact_block:
    "it ended with contact details. Never write email addresses, phone numbers or links after the sign-off",
  unknown_link:
    "it contained a link or email address that is not in the thread or the instructions. Use a gap instead",
  unknown_number:
    "it contained a number, date, time or amount that is not in the thread or the instructions. Use a gap instead",
};

export const MALFORMED_FEEDBACK =
  "its gaps did not match its {{gap:N}} tokens. Every token needs exactly one gaps entry with the same id, and every entry needs exactly one token";

export interface CheckSources {
  readonly ownerName: string;
  readonly signature: string | null;
  readonly texts: readonly string[];
}

const GAP_TOKEN = /\{\{gap:\d+\}\}/g;
const LINK = /\b(?:https?:\/\/|www\.)[^\s<>"]+|[\w.+-]+@[\w-]+(?:\.[\w-]+)+/gi;
const PHONE = /\+?\d[\d\s().-]{6,}\d/;
const NUMBER = /\d+(?:[.,:]\d+)*/g;
const TRAILING_PUNCTUATION = /[.,;:!?)\]'"]+$/;
const PARAGRAPH_BREAK = /\n\s*\n/;
const WORD = /\S+/g;

const normalizeLine = (line: string) => line.trim().toLowerCase();
const normalizeLink = (link: string) =>
  link.toLowerCase().replace(TRAILING_PUNCTUATION, "");
const normalizeNumber = (number: string) =>
  number.replaceAll(",", "").replace(TRAILING_PUNCTUATION, "");

const lines = (text: string) =>
  text
    .split("\n")
    .map(normalizeLine)
    .filter((line) => line !== "");

const repeatsSignature = (body: string, sources: CheckSources) => {
  if (sources.signature === null) {
    return false;
  }
  const name = normalizeLine(sources.ownerName);
  const firstName = name.split(" ")[0] ?? name;
  const signatureLines = new Set(
    lines(sources.signature).filter(
      (line) =>
        (line.match(WORD)?.length ?? 0) >= 2 &&
        line !== name &&
        line !== firstName
    )
  );
  return lines(body).some((line) => signatureLines.has(line));
};

const SIGN_OFF_LINES = 5;

const hasContactBlock = (body: string) => {
  const paragraphs = body.trim().split(PARAGRAPH_BREAK);
  const closing = lines(paragraphs.at(-1) ?? "");
  if (paragraphs.length < 2 || closing.length > SIGN_OFF_LINES) {
    return false;
  }
  return closing.some(
    (line) => PHONE.test(line) || (line.match(LINK)?.length ?? 0) > 0
  );
};

const unknownLink = (body: string, corpus: string) =>
  (body.match(LINK) ?? [])
    .map(normalizeLink)
    .some((link) => !corpus.includes(link));

const unknownNumber = (body: string, corpus: string) => {
  const known = new Set((corpus.match(NUMBER) ?? []).map(normalizeNumber));
  return (body.match(NUMBER) ?? [])
    .map(normalizeNumber)
    .some((number) => !known.has(number));
};

const RULES: readonly {
  readonly rule: DraftRule;
  readonly breaks: (
    body: string,
    sources: CheckSources,
    corpus: string
  ) => boolean;
}[] = [
  { rule: "signature", breaks: repeatsSignature },
  { rule: "contact_block", breaks: (body) => hasContactBlock(body) },
  {
    rule: "unknown_link",
    breaks: (body, _, corpus) => unknownLink(body, corpus),
  },
  {
    rule: "unknown_number",
    breaks: (body, _, corpus) => unknownNumber(body, corpus),
  },
];

export const checkDraft = (
  draft: Draft,
  sources: CheckSources
): Either.Either<Draft, DraftRejected> => {
  const body = draft.body.replace(GAP_TOKEN, " ");
  const corpus = sources.texts.join("\n").toLowerCase();
  const broken = RULES.find(({ breaks }) => breaks(body, sources, corpus));
  return broken === undefined
    ? Either.right(draft)
    : Either.left(new DraftRejected({ rule: broken.rule }));
};
