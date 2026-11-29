import { type Draft, GAP_TOKEN } from "@avazal/schema/mail/ai";
import { Either, Schema } from "effect";
import { countWords, type ReplyLength } from "../replies/reply-style";

const URL_SHORTENER_HOSTS: ReadonlySet<string> = new Set([
  "bit.ly",
  "tinyurl.com",
  "t.co",
  "goo.gl",
  "ow.ly",
  "is.gd",
  "buff.ly",
  "rebrand.ly",
  "cutt.ly",
  "shorturl.at",
  "tiny.cc",
  "rb.gy",
  "t.ly",
  "bl.ink",
]);

export const DraftRule = Schema.Literal(
  "signature",
  "contact_block",
  "unknown_link",
  "unknown_number",
  "deferred_answer",
  "assumed_availability",
  "inexact_times",
  "third_person_owner",
  "url_shortener",
  "fake_reply",
  "hidden_text",
  "committed_date",
  "promised_timing",
  "claimed_attachment",
  "assumed_plan",
  "unasked_promise",
  "affirmed_fact",
  "claim_beside_gap",
  "too_short",
  "too_long"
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
  assumed_availability:
    'it said the owner can make a proposed day or time ("I can make Tuesday", "I\'m free on the 4th", "Tuesday works"), even with a gap after it. The owner\'s availability is not in the thread, so the gap must hold the whole availability answer and sit before the day: write "I\'m {{gap:1}} for the meeting on Tuesday" or "On Tuesday I\'m {{gap:1}}". Never write "I can make", "I\'m free", "I\'m available" or "works" next to the day',
  inexact_times:
    "it wrote a meeting time itself. Write the token {{times}} on its own line where the offered times go, since it becomes the exact list, and name no other day or time",
  third_person_owner:
    'it called the person writing "the owner", copying these instructions. Write in the first person, as "I" and "my calendar"',
  url_shortener:
    "it used a link shortener. Spam filters distrust shortened links, so never use bit.ly, tinyurl or similar",
  fake_reply:
    'it started with "Re:" or "Fwd:" like a subject line. Write only the body of the reply',
  hidden_text:
    "it contained invisible characters. Write plain visible text only",
  committed_date:
    'it committed the owner to a date from the thread ("I\'d be happy to give the talk on March 12"). Accepting is a decision, but being free on that date is a fact: write "Yes, I\'d love to give the talk. On March 12 I\'m {{gap:1}}."',
  promised_timing:
    'it said when something will happen or arrive ("It will be in the pre-read before Thursday"). Give the fact now through its gap and leave out any sentence about timing',
  claimed_attachment:
    'it said a file is attached, in any language. A draft cannot attach files: give the file through a gap, as in "Here is the logo: {{gap:1}}"',
  assumed_plan:
    'it said whether a plan or roadmap item exists ("I have no plan to add a standard licence yet"). Plans and roadmap are facts the owner holds: write "Plans for a standard licence: {{gap:1}}."',
  affirmed_fact:
    'it said yes and then put a gap after it ("Yes, we can export to Parquet: {{gap:1}}", in any language). The gap holds the whole yes or no: "Exporting to Parquet is {{gap:1}}."',
  claim_beside_gap:
    'it asserted the uncertain claim and put a gap beside it ("It would be included in your current plan {{gap:2}}."). The gap holds the claim itself, so the rest of the sentence cannot assert it: "Whether it\'s included in your plan is {{gap:2}}."',
  unasked_promise:
    'it promised something nobody asked for ("I\'ll make sure the Monday run is covered"). Answer only what the email asked and leave the promise out',
  too_short:
    "it was shorter than the examples. Keep every answer and add a short thanks or acknowledgement like the examples use, with no new facts, plans or promises",
  too_long:
    "it was much longer than the examples. Keep one short sentence per question or request and drop everything else",
  deferred_answer:
    "it promised to confirm, follow up or get back later. Answer now, and use a gap for any fact you do not have",
};

export const MALFORMED_FEEDBACK =
  "its gaps did not match its {{gap:N}} tokens. Every token needs exactly one gaps entry with the same id, and every entry needs exactly one token";

export interface CheckSources {
  readonly length: ReplyLength | null;
  readonly offeredTimes: readonly string[];
  readonly ownerName: string;
  readonly ownerStatements: readonly string[];
  readonly signature: string | null;
  readonly signOff: string | null;
  readonly texts: readonly string[];
}

const LINK = /\b(?:https?:\/\/|www\.)[^\s<>"]+|[\w.+-]+@[\w-]+(?:\.[\w-]+)+/gi;
const PHONE = /\+?\d[\d\s().-]{6,}\d/;
const NUMBER = /\d+(?:[.,:]\d+)*/g;
const TRAILING_PUNCTUATION = /[.,;:!?)\]'"]+$/;
const PARAGRAPH_BREAK = /\n\s*\n/;
const WORD = /\S+/g;
const MONTH =
  "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const DAY = `(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|today|next week|that day|that date|${MONTH})`;
const AVAILABILITY = new RegExp(
  `\\b(?:i can (?:make|do)|i'm free|i am free|i'm available|i am available)\\b[^.\\n]{0,30}?\\b(${DAY})\\b|\\b(${DAY})\\b[^.\\n]{0,30}\\b(?:works|is fine|is good|suits)\\b`,
  "gi"
);
const DATE = `(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|${MONTH}\\s+\\d{1,2}(?:st|nd|rd|th)?|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}|the\\s+\\d{1,2}(?:st|nd|rd|th))`;
const COMMITMENT = new RegExp(
  `\\b(?:i['’]d (?:be happy|be glad|love)|i would (?:be happy|be glad|love)|happy to|glad to|i can|i['’]ll|i will|count me in|see you)\\b[^.\\n]{0,60}?\\bon (${DATE})\\b`,
  "gi"
);
const PROMISE =
  /\b(?:i['’]ll|i will|we['’]ll|we will) (?:make sure|ensure|guarantee)\b/i;
const TIMING = new RegExp(
  `(?:\\b(?:it|this|that|these|they|you|the\\s+[\\w-]+)|(?:^|[.!?:]\\s+|\\n\\s*)(?!(?:i|we)\\b)[\\w-]+)(?:\\s+(?:will|is|are)|['’](?:ll|s))\\b([^.\\n]{0,60}?\\b(?:before|by|ahead of)\\s+(?:the\\s+)?(?:${DAY}|tonight|end of (?:the )?(?:day|week|month)|the (?:call|meeting)))\\b`,
  "gi"
);
const ATTACHED =
  /\b(?:i['’]ve attached|i have attached|attached (?:is|are)|(?:please )?(?:find|see) attached|(?:is|are) attached|attaching|ci-joint|(?:est|sont) joint(?:e|es|s)?|je joins|adjunto (?:el|la|los|las)|(?:está|están|va|van) adjunt[oa]s?|anbei|in allegato)\b/iu;
const NO_PLAN =
  /(?:\b(?:have|has|there(?:['’]s| is| are)) no (?:\w+ )?plans?|\bno plans? to|(?:\bnot|n['’]t) (?:planning|planned|on (?:the|our) roadmap))\b/gi;
const AFFIRMED_GAP =
  /(?:^|[\s¡¿"(])(?:yes|yeah|sí|oui|ja|sim)(?!\p{L})[^.?!\n]*[:\u2013\u2014-]\s*\{\{gap:\d+\}\}/iu;
const SPACES = /\s+/g;
const TIME_OF_DAY = /\b(\d{1,2}(?::\d{2})?)\s?(am|pm)\b/gi;
const DEFERRAL =
  /\b(?:i['’]ll|i will|we['’]ll|we will)\s+(?:confirm|let you know|follow up|get back to you|circle back|keep you posted|update you|(?:send|share|get) (?:it|this|these|them|that)(?: over| through| across)?(?: to you)? (?:by|before))\b/i;

const SUBJECT_PREFIX = /^\s*(?:re|fwd?|fw)\s*:/i;
const INVISIBLE = /[\u00ad\u200b-\u200f\u2060-\u2064\ufeff]/;
const LEADING_WWW = /^www\./;

const hostOf = (link: string) => {
  try {
    return new URL(link.startsWith("http") ? link : `https://${link}`).hostname
      .toLowerCase()
      .replace(LEADING_WWW, "");
  } catch {
    return "";
  }
};

const usesShortener = (body: string) =>
  (body.match(LINK) ?? []).some((link) =>
    URL_SHORTENER_HOSTS.has(hostOf(normalizeLink(link)))
  );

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

const DAY_KEY_LENGTH = 3;

const availableDays = (text: string) =>
  [...text.matchAll(AVAILABILITY)].map((match) =>
    (match[1] ?? match[2] ?? "").toLowerCase().slice(0, DAY_KEY_LENGTH)
  );

const DAY_NAME =
  /\b(?:mon|tue|wed|thu|fri|sat|sun|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/gi;

const offeredDays = (label: string) =>
  (label.match(DAY_NAME) ?? []).map((day) =>
    day.toLowerCase().slice(0, DAY_KEY_LENGTH)
  );

const timesOfDay = (text: string) =>
  [...text.matchAll(TIME_OF_DAY)].map(([, clock, half]) =>
    `${clock}${half}`.toLowerCase()
  );

const assumesAvailability = (body: string, sources: CheckSources) => {
  const stated = new Set([
    ...sources.ownerStatements.flatMap(availableDays),
    ...sources.offeredTimes.flatMap(offeredDays),
  ]);
  const offered = new Set(sources.offeredTimes.flatMap(timesOfDay));
  return (
    availableDays(body).some((day) => !stated.has(day)) ||
    (offered.size > 0 && timesOfDay(body).some((time) => !offered.has(time)))
  );
};

const withoutLabels = (body: string, labels: readonly string[]) =>
  labels.reduce((rest, label) => rest.split(label).join(" "), body);

const inexactTimes = (body: string, sources: CheckSources) =>
  sources.offeredTimes.length > 0 &&
  timesOfDay(withoutLabels(body, sources.offeredTimes)).length > 0;

const OWNER_MENTION = /\bthe owner\b/i;
const OWNER_CALENDAR =
  /\bthe owner(?:['\u2019]s)? (?:calendar|schedule|availability|is free|is available|can make)\b/i;

const spaced = (text: string) => text.toLowerCase().replace(SPACES, " ");

const commitsToDate = (body: string, sources: CheckSources) => {
  const stated = spaced(
    [...sources.ownerStatements, ...sources.offeredTimes].join("\n")
  );
  return [...body.matchAll(COMMITMENT)].some(
    ([, date]) => !stated.includes(spaced(date ?? ""))
  );
};

const plain = (text: string) => spaced(text).replaceAll("’", "'").trim();

const unstated = (pattern: RegExp, body: string, corpus: string) => {
  const stated = plain(corpus);
  return [...body.matchAll(pattern)].some(
    ([phrase, claim]) => !stated.includes(plain(claim ?? phrase))
  );
};

const promisesUnasked = (body: string, sources: CheckSources) =>
  PROMISE.test(body) &&
  !sources.ownerStatements.some((text) => PROMISE.test(text));

const lengthRule = (draft: Draft, sources: CheckSources): DraftRule | null => {
  if (sources.length === null) {
    return null;
  }
  const words = countWords(draft.body);
  if (words < sources.length.floor) {
    return "too_short";
  }
  return words > sources.length.ceiling ? "too_long" : null;
};

export const isSoftRule = (rule: DraftRule) =>
  rule === "too_short" || rule === "too_long";

const narratesOwner = (body: string, corpus: string) =>
  OWNER_CALENDAR.test(body) ||
  (OWNER_MENTION.test(body) && !OWNER_MENTION.test(corpus));

const RULES: readonly {
  readonly rule: DraftRule;
  readonly breaks: (
    body: string,
    sources: CheckSources,
    corpus: string
  ) => boolean;
}[] = [
  { rule: "hidden_text", breaks: (body) => INVISIBLE.test(body) },
  { rule: "fake_reply", breaks: (body) => SUBJECT_PREFIX.test(body) },
  { rule: "url_shortener", breaks: (body) => usesShortener(body) },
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
  { rule: "deferred_answer", breaks: (body) => DEFERRAL.test(body) },
  {
    rule: "assumed_availability",
    breaks: assumesAvailability,
  },
  { rule: "committed_date", breaks: commitsToDate },
  { rule: "unasked_promise", breaks: promisesUnasked },
  {
    rule: "promised_timing",
    breaks: (body, _, corpus) => unstated(TIMING, body, corpus),
  },
  { rule: "claimed_attachment", breaks: (body) => ATTACHED.test(body) },
  {
    rule: "assumed_plan",
    breaks: (body, _, corpus) => unstated(NO_PLAN, body, corpus),
  },
  { rule: "inexact_times", breaks: inexactTimes },
  {
    rule: "third_person_owner",
    breaks: (body, _, corpus) => narratesOwner(body, corpus),
  },
];

const SENTENCE = /[^.!?\n]+[.!?]?/g;
const HAS_GAP = /\{\{gap:\d+\}\}/;
const LABELLED_GAP = /:\s*\{\{gap:\d+\}\}/;
const WHETHER = /\bwhether\b/i;
const INCLUSION_CLAIM =
  /\b(?:(?:is|are|it['’]s|would be|will be|be)\s+included|included (?:in|with)|no extra (?:cost|charge)|at no (?:extra )?cost)\b/i;

const claimsBesideGap = (body: string) =>
  (body.match(SENTENCE) ?? []).some(
    (sentence) =>
      HAS_GAP.test(sentence) &&
      INCLUSION_CLAIM.test(sentence) &&
      !WHETHER.test(sentence) &&
      !LABELLED_GAP.test(sentence)
  );

const OWNER_WILL = /^(?:i|we)(?:['’]ll|\s+will)\s+(\p{L}[\p{L}-]*)/iu;

const commitsAfterGap = (body: string, asked: string) => {
  const sentences = (body.match(SENTENCE) ?? []).map((sentence) =>
    sentence.trim()
  );
  const lastGap = sentences.findLastIndex((sentence) => HAS_GAP.test(sentence));
  return (
    lastGap >= 0 &&
    sentences.slice(lastGap + 1).some((sentence) => {
      const verb = OWNER_WILL.exec(sentence)?.[1];
      return verb !== undefined && !new RegExp(`\\b${verb}`, "iu").test(asked);
    })
  );
};

const SENTENCE_END = /[.!?]$/;

export const withSignOffLine = (
  draft: Draft,
  signOff: string | null
): Draft => {
  const name = signOff?.split("\n").at(-1);
  const body = draft.body.trimEnd();
  const last = body.split("\n").at(-1) ?? "";
  if (
    name === undefined ||
    last.trim() === name ||
    !last.endsWith(` ${name}`)
  ) {
    return draft;
  }
  const rest = body.slice(0, -name.length).trimEnd();
  return SENTENCE_END.test(rest)
    ? { ...draft, body: `${rest}\n\n${name}` }
    : draft;
};

export const checkDraft = (
  draft: Draft,
  sources: CheckSources
): Either.Either<Draft, DraftRejected> => {
  const body = draft.body.replace(GAP_TOKEN, " ");
  const corpus = [...sources.texts, ...sources.offeredTimes]
    .join("\n")
    .toLowerCase();
  if (AFFIRMED_GAP.test(draft.body)) {
    return Either.left(new DraftRejected({ rule: "affirmed_fact" }));
  }
  if (claimsBesideGap(draft.body)) {
    return Either.left(new DraftRejected({ rule: "claim_beside_gap" }));
  }
  const broken = RULES.find(({ breaks }) => breaks(body, sources, corpus));
  if (broken !== undefined) {
    return Either.left(new DraftRejected({ rule: broken.rule }));
  }
  if (
    commitsAfterGap(draft.body, [corpus, ...sources.ownerStatements].join("\n"))
  ) {
    return Either.left(new DraftRejected({ rule: "unasked_promise" }));
  }
  const length = lengthRule(draft, sources);
  return length === null
    ? Either.right(draft)
    : Either.left(new DraftRejected({ rule: length }));
};
