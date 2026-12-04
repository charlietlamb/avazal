import { testConcepts, testQualifiers } from "./concepts-test";
import type { PhraseBook } from "./phrase-book";

export const testPhrases: PhraseBook = {
  concepts: testConcepts,
  qualifiers: testQualifiers,
  captions: [
    "recording of #{n}",
    "pull {n} clip",
    "pr-{n}-preview",
    "{n} - with the change",
  ],
  fileTitles: ["clip", "feature tour", "recording"],
  closers: ["Resolves", "resolved", "Close", "Fix"],
  rootUrl: [
    "Awaiting feedback ({url}), the goal is to {ask}.",
    "Putting this up for a look → {url}. Aim: {ask}.",
    "Here's the pull request: {url} It gets us to {ask}.",
  ],
  rootKey: [
    "Working through {key} now ({ask}).",
    "Re {key}: aiming to {ask}, thoughts welcome.",
  ],
  rootPlain: [
    "Here's a tour of the change to {ask}. Let me know what you think.",
    "Finished a draft that lets us {ask}; see the attachment.",
  ],
  rootVague: [
    "Posting a clip of the latest state, tell me if anything looks off.",
    "Mid-week update with a recording, comments appreciated.",
  ],
  replyUrl: ["patch for reference → {url}", "changes are over at {url}"],
  asks: [
    "Works for me. Any chance we can {ask} as well?",
    "Small request: please make it possible to {ask}.",
    "Thoughts on letting people {ask}?",
  ],
  vagueAsks: [
    "Works for me. Any chance of a setting to turn it off?",
    "Small request: please review the error message wording.",
  ],
  acks: ["yep, putting that in", "makes sense, doing it now", "will do"],
  followUps: [
    "Another idea, shift this option to the earlier screen and populate it automatically.",
    "Nit on my end: the wording is ambiguous and the preset ought to track the tenant's choices.",
  ],
  thanks: ["great, thank you", "looks right now"],
  ticketBodies: [
    "Context: raised by support. {title}. Should be a small change.",
    "Tracking from the planning doc: {title}. Needs a design pass first.",
  ],
  prBodyPlain: [
    "Summary: {pr}. Covered by new integration specs.",
    "Notes → {pr}. Docs updated.",
  ],
  prBodyClosing: [
    "{pr}.\n\n{closer} {key}",
    "This is the implementation of {pr}. {closer} {key}",
  ],
  prBodyUrl: [
    "{pr}.\n\nSpec lives at {ticketUrl}",
    "Tracking issue → {ticketUrl}. {pr}.",
  ],
  prTitleKey: ["{title} ({key})", "{title} [{key}]"],
  branchKey: ["feat/{key}-{slug}", "{key}_{slug}"],
  branchPlain: ["feat/{slug}", "{user}-{slug}-wip"],
  hedgeUrl: [
    "fwiw {url} came up earlier but I don't think it applies",
    "no relation to {url} as far as I can tell",
    "{url} seems adjacent, but it's a distinct issue",
  ],
  hedgeKey: [
    "not blocked by {key}, that one is its own thing",
    "side note: {key} is a different problem altogether",
  ],
  hedgeFrames: [
    "Question from sales about how to {other}. {hedge}",
    "Someone is asking to {other}; {hedge}",
  ],
  sessionTitleKey: ["Agent run for {key} done", "{key}: session complete"],
  sessionPlain: ["Agent run finished"],
  sessionText: [
    "Applied the edit, ran the suite and pushed the work for a person to look at.",
  ],
};
