import type { JevAnswers } from "@avazal/jev/jev-reply";
import { Option, Record, Schema } from "effect";

const YES = 0.93;
const NO = 0.05;

const AskState = Schema.Struct({
  ask: Schema.optional(Schema.String),
  message: Schema.String,
});

const decodeAskState = Schema.decodeUnknownOption(AskState);

const ASKS = /\?|\b(please|can you|could you|let me know)\b/i;
const WORK = /\b(fix|cap|send|ship|build|change|review|renew|update)\b/i;
const WITHDRAWS =
  /\b(never ?mind|sorted|figured it out|no longer need|ignore that)\b/i;
const HOLDS =
  /\?|\+1|\b(thanks|on it|looking|will check|in progress|curious)\b/i;

const LOW = /\b(fyi|no rush|whenever|lol|lunch|coffee)\b/i;
const WAITING_ON_ASKER =
  /\b(i['’]m|i am|we['’]re|we are) (still )?blocked (until|without|on)\b/i;
const CODE = /\b(pr|pull request|deploy|ci|build|merge|code|review)\b/i;
const ROUTINE = 0.3;

const NoteState = Schema.Struct({ note: Schema.String });
const decodeNoteState = Schema.decodeUnknownOption(NoteState);

const NOTE_WORDS: Readonly<Record<string, RegExp>> = {
  slack: /\bslack\b/i,
  email: /\be-?mails?\b/i,
  github: /\bgithub\b/i,
  linear: /\blinear\b/i,
  code: /\bcode\b/i,
};

const SKIPS = /\b(ignore|skip|hide|without|don't|do not|no)\b/i;
const CLAUSES = /[.;,]/;

const pickOf = (note: string, word: RegExp) => {
  const clause = note.split(CLAUSES).find((part) => word.test(part));
  if (clause === undefined) {
    return "neutral";
  }
  return SKIPS.test(clause) ? "skip" : "flag";
};

export const noteAnswerOf = (key: string, state: unknown) => {
  const word = NOTE_WORDS[key];
  return word === undefined
    ? Option.none()
    : Option.map(decodeNoteState(state), ({ note }) => {
        const pick = pickOf(note, word);
        return { skip: NO, flag: NO, neutral: NO, [pick]: YES };
      });
};

const CUSTOMER_PROMISE =
  /\bI[’']ll update Globex when the export fix is live\b/i;
const CUSTOMER_ASK = /\bGlobex\b.*\bCSV export\b/i;
const CUSTOMER_UPDATE = /^Hi Globex, the export fix is live\b/i;

const RULES: Readonly<
  Record<string, (message: string, ask: string | undefined) => boolean | number>
> = {
  promisesCustomerUpdate: (message, ask) =>
    ask !== undefined && CUSTOMER_PROMISE.test(message),
  deliversCustomerUpdate: (message, ask) =>
    ask !== undefined &&
    CUSTOMER_ASK.test(ask) &&
    CUSTOMER_UPDATE.test(message),
  important: (message) => (LOW.test(message) ? ROUTINE : YES),
  blocking: (message) => ASKS.test(message) && WAITING_ON_ASKER.test(message),
  aboutCode: (message) => CODE.test(message),
  asksAction: (message) => ASKS.test(message),
  requestsWork: (message) => ASKS.test(message) && WORK.test(message),
  withdraws: (message, ask) => ask !== undefined && WITHDRAWS.test(message),
  answers: (message, ask) =>
    ask !== undefined && !(WITHDRAWS.test(message) || HOLDS.test(message)),
};

export const askAnswerOf = (key: string, state: unknown) => {
  const rule = RULES[key];
  return rule === undefined
    ? Option.none()
    : Option.map(decodeAskState(state), ({ message, ask }) => {
        const found = rule(message, ask);
        if (typeof found === "number") {
          return found;
        }
        return found ? YES : NO;
      });
};

export const askAnswers: JevAnswers = ({ questions, state }) =>
  Record.filterMap(questions, (_, key) =>
    Option.orElse(askAnswerOf(key, state), () => noteAnswerOf(key, state))
  );
