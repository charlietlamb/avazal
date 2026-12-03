const CLAUSE_BREAK = /[,;\n]+\s*|[.!?](?=\s|$)\s*/;
const COORDINATE = /\s+\b(?:and|or|then)\s+/i;
const LEADING_COORDINATE = /^(?:and|or|then)\s+/i;
const EVENT_START = /^(?:when(?:ever)?|once|after|upon)\s+/i;
const EVENT_ON = /^on\s+/i;
const EVENT_SUFFIX = /\b(?:when(?:ever)?|once|after|upon)\s+/i;
const PR_SUBJECT =
  /^(?:(?:a|any|the|my|our|your)\s+)?(?:new\s+)?(?:github\s+)?(?:prs?|pull requests?)\b(?:\s+(?:in|for|on|from)\s+[^\s,]+)?\s+(?:(?:is|are|was|were|gets?|has been|have been)\s+)?merg(?:e|es|ed)\b/i;
const PR_ACTOR =
  /^(?:(?:someone|anyone|somebody|i|we|you|they|github)\s+merges?|merging|merges?\s+of)\s+(?:(?:a|any|the|my|our|your)\s+)?(?:github\s+)?(?:prs?|pull requests?)\b/i;
const SCHEDULE =
  /^(?:every|each|on)\s+(?:day|week|month|morning|evening|weekday|weekend|mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?|\d)\b|^(?:daily|weekly|monthly|at\s+\d)\b/i;
const MESSAGE =
  /^(?:(?:someone|anyone|somebody|i|we|you|they)\s+(?:posts?|messages?|writes?|repl(?:y|ies)|sends?)\b|(?:(?:a|an|any|each|every|new|slack|channel|direct)\s+)+(?:messages?|posts?|dms?|emails?)\b|everything\s+(?:new|posted)\b)/i;

const MESSAGE_DESTINATION =
  /^(?:(?:(?:the|my|our|your)\s+)?(?:#[\w-]+(?:\s+channel)?|dms?|(?:slack\s+)?channels?)|i|we|you|they|someone|anyone|somebody)\s+(?:gets?|receives?)\s+(?:(?:a|an|any|new|slack|direct)\s+)*(?:messages?|posts?|dms?)\b/i;

const isGithub = (text: string) => PR_SUBJECT.test(text) || PR_ACTOR.test(text);

function eventOf(
  clause: string,
  allowBare: boolean,
  allowSuffix: boolean
): "github" | "ordinary" | null {
  const explicit = EVENT_START.test(clause);
  const event = clause.replace(EVENT_START, "").replace(EVENT_ON, "");
  if ((explicit || allowBare || event !== clause) && isGithub(event)) {
    return "github";
  }
  if (
    explicit ||
    SCHEDULE.test(clause) ||
    (allowBare && (MESSAGE.test(event) || MESSAGE_DESTINATION.test(event)))
  ) {
    return "ordinary";
  }

  const suffix = allowSuffix ? clause.split(EVENT_SUFFIX)[1] : undefined;
  if (suffix !== undefined) {
    return isGithub(suffix) ? "github" : "ordinary";
  }
  return null;
}

export function classifyTriggerEvent(text: string, savedText?: string) {
  let found: ReturnType<typeof eventOf> = null;
  for (const [index, part] of text.trim().split(CLAUSE_BREAK).entries()) {
    const coordinated = LEADING_COORDINATE.test(part);
    const [first = "", ...rest] = part
      .replace(LEADING_COORDINATE, "")
      .split(COORDINATE);
    const event = eventOf(
      first,
      index === 0 || (coordinated && found !== null),
      index === 0
    );
    for (const candidate of [
      event,
      ...rest.map((clause) => eventOf(clause, event !== null, false)),
    ]) {
      if (candidate !== null) {
        if (found !== null) {
          return "conflict";
        }
        found = candidate;
      }
    }
  }
  return text !== savedText && found === "github" ? "github" : "ordinary";
}

export const TRIGGER_EVENT_CONFLICT = {
  _tag: "Clarify",
  question:
    "Which event should start this trigger? Describe one event at a time.",
  choices: [],
} as const;
