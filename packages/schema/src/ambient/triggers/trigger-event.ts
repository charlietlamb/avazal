const CLAUSE_BREAK = /[,;\n](?!\s*(?:and|or)\s)\s*|[.!?](?=\s|$)\s*/i;
const COORDINATE = /(?:[,;]\s*|\s+)\b(and|or|then)\s+/i;
const SHARED_SUBJECT_CONDITION =
  /^(?:has|have|is|are|was|were|passes|contains)\s+/i;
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
const MESSAGE_ACTOR =
  /^(?:someone|anyone|somebody|i|we|you|they)\s+(?:posts?|messages?|writes?|repl(?:y|ies)|sends?)\b/i;
const MESSAGE =
  /^(?:(?:(?:a|an|any|each|every|new|slack|channel|direct)\s+)+(?:messages?|posts?|dms?|emails?)\b|everything\s+(?:new|posted)\b)/i;

const MESSAGE_DESTINATION =
  /^(?:(?:(?:the|my|our|your)\s+)?(?:#[\w-]+(?:\s+channel)?|dms?|(?:slack\s+)?channels?)|i|we|you|they|someone|anyone|somebody)\s+(?:gets?|receives?)\s+(?:(?:a|an|any|new|slack|direct)\s+)*(?:messages?|posts?|dms?)\b/i;

const INLINE_ACTION =
  /^(?:(?:into|to|on)\s+(?:the\s+)?\S+\s+(?:branch\s+)?)?(?:please\s+)?(?:archive|create|draft|email|link|log|message|notify|open|post|reply|send|summarize|tell|update)\b/i;

const githubPrefix = (text: string) =>
  text.match(PR_SUBJECT)?.[0] ?? text.match(PR_ACTOR)?.[0];

function hasInlineGithubAction(clause: string, allowSuffix: boolean) {
  const event = clause.replace(EVENT_START, "").replace(EVENT_ON, "");
  const suffix = allowSuffix ? clause.split(EVENT_SUFFIX)[1] : undefined;
  const text = githubPrefix(event) ? event : (suffix ?? "");
  const prefix = githubPrefix(text);
  return (
    prefix !== undefined && INLINE_ACTION.test(text.slice(prefix.length).trim())
  );
}

function eventOf(
  clause: string,
  allowBare: boolean,
  allowSuffix: boolean
): "github" | "ordinary" | null {
  const explicit = EVENT_START.test(clause);
  const event = clause.replace(EVENT_START, "").replace(EVENT_ON, "");
  if ((explicit || allowBare || event !== clause) && githubPrefix(event)) {
    return "github";
  }
  if (
    explicit ||
    SCHEDULE.test(clause) ||
    (allowBare &&
      (MESSAGE_ACTOR.test(event) ||
        MESSAGE.test(event) ||
        MESSAGE_DESTINATION.test(event)))
  ) {
    return "ordinary";
  }

  const suffix = allowSuffix ? clause.split(EVENT_SUFFIX)[1] : undefined;
  if (suffix !== undefined) {
    return githubPrefix(suffix) ? "github" : "ordinary";
  }
  return null;
}

function eventAfterAction(clause: string): ReturnType<typeof eventOf> {
  const explicit = eventOf(clause, false, false);
  if (explicit !== null) {
    return explicit;
  }
  if (githubPrefix(clause)) {
    return "github";
  }
  return MESSAGE_ACTOR.test(clause) || MESSAGE_DESTINATION.test(clause)
    ? "ordinary"
    : null;
}

function eventsIn(
  part: string,
  allowBare: boolean,
  allowSuffix: boolean,
  followsEvent: boolean
) {
  const [first = "", ...rest] = part.split(COORDINATE);
  const event = eventOf(first, allowBare, allowSuffix);
  const inAction =
    event === "github" && hasInlineGithubAction(first, allowSuffix);
  const candidates = [event];
  let ambiguous = false;
  for (let i = 0; i < rest.length; i += 2) {
    const clause = rest[i + 1] ?? "";
    const candidate =
      inAction || (event === null && followsEvent)
        ? eventAfterAction(clause)
        : eventOf(clause, event !== null, false);
    if (candidate !== null) {
      candidates.push(candidate);
    } else if (
      event !== null &&
      !inAction &&
      !(
        rest[i]?.toLowerCase() === "and" &&
        SHARED_SUBJECT_CONDITION.test(clause)
      )
    ) {
      ambiguous = true;
    }
  }
  if (ambiguous && candidates.includes("github")) {
    candidates.push("ordinary");
  }
  return candidates.filter((candidate) => candidate !== null);
}

export function classifyTriggerEvent(text: string, savedText?: string) {
  let found: ReturnType<typeof eventOf> = null;
  for (const [index, part] of text.trim().split(CLAUSE_BREAK).entries()) {
    const coordinated = LEADING_COORDINATE.test(part);
    const events = eventsIn(
      part.replace(LEADING_COORDINATE, ""),
      index === 0 || (coordinated && found !== null),
      index === 0,
      found !== null
    );
    if (events.length > 1 || (events.length === 1 && found !== null)) {
      return "conflict";
    }
    found = events[0] ?? found;
  }
  return text !== savedText && found === "github" ? "github" : "ordinary";
}

export const TRIGGER_EVENT_CONFLICT = {
  _tag: "Clarify",
  question:
    "Which event should start this trigger? Describe one event at a time.",
  choices: [],
} as const;
