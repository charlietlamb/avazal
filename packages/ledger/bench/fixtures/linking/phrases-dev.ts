import { devConcepts, devQualifiers } from "./concepts-dev";
import type { PhraseBook } from "./phrase-book";

export const devPhrases: PhraseBook = {
  concepts: devConcepts,
  qualifiers: devQualifiers,
  captions: [
    "demo – PR {n}",
    "PR {n} walkthrough",
    "Before / after (PR #{n})",
    "walkthrough for PR{n}",
  ],
  fileTitles: ["quick demo", "screen capture", "before and after"],
  closers: ["Fixes", "closes", "Fixed"],
  rootUrl: [
    "Opened {url} so we can {ask}. Review welcome.",
    "{url} is ready for review. It lets us {ask}.",
    "Made a PR to {ask}: {url}",
  ],
  rootKey: [
    "Starting {key}: the goal is to {ask}. Will post progress here.",
    "Picked up {key} today, we should {ask}.",
  ],
  rootPlain: [
    "Recording attached showing how we can {ask}. Ready for eyes.",
    "First pass at being able to {ask}, clip below.",
  ],
  rootVague: [
    "Recorded a quick walkthrough of what I've been working on, would love a second pair of eyes.",
    "Sharing my progress so far, feedback welcome before I wrap up.",
  ],
  replyUrl: [
    "PR is here if anyone wants to read the diff: {url}",
    "Link for the code side: {url}",
  ],
  asks: [
    "Looks good. Could we add an option to {ask} too?",
    "Nice, can we also {ask}?",
    "One thing, could we add an option to {ask}?",
  ],
  vagueAsks: [
    "Looks good. Could we make the default configurable?",
    "Can you double check the empty state before merging?",
  ],
  acks: ["adding", "on it", "good call, I'll tack it on"],
  followUps: [
    "Late thought: could we put that in the admin settings and prefill it from the account?",
    "Also noticed the label could be clearer, and the default should come from the workspace profile.",
  ],
  thanks: ["thanks, that works", "perfect"],
  ticketBodies: [
    "{title}. Came up in the weekly review and has no owner yet.",
    "Customers have asked for this twice this month: {title}. No migration expected.",
  ],
  prBodyPlain: [
    "{pr}.\n\nTests added for the new path; no schema changes.",
    "What this does: {pr}. Includes a small refactor of the form handler.",
  ],
  prBodyClosing: [
    "{closer} {key}\n\n{pr}. Tests added.",
    "{closer} {key}. {pr}.",
  ],
  prBodyUrl: [
    "Linear: {ticketUrl}\n\n{pr}. Tests added.",
    "Ticket {ticketUrl}. {pr}.",
  ],
  prTitleKey: ["[{key}] {title}", "{key}: {title}"],
  branchKey: ["{user}/{key}-{slug}", "{user}/{key}/{slug}"],
  branchPlain: ["{user}/{slug}", "{slug}"],
  hedgeUrl: [
    "is this related to {url}? probably not",
    "not the same as {url}, just looks similar",
    "ignore {url}, that's a different thing",
  ],
  hedgeKey: [
    "unrelated, but {key} is still open",
    "separate from {key}, which nobody has picked up",
  ],
  hedgeFrames: [
    "A customer asked if we can {other} - {hedge}",
    "Support wants us to {other}, {hedge}",
  ],
  sessionTitleKey: ["Codex completed {key}", "Finished the {key} task"],
  sessionPlain: ["Codex completed a coding task"],
  sessionText: [
    "Implemented the change, ran the tests, and left the branch ready for review.",
  ],
};
