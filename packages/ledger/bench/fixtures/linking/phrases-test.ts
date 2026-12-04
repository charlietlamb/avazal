import { testConcepts, testQualifiers } from "./concepts-test";
import type { PhraseBook } from "./phrase-book";

export const testPhrases: PhraseBook = {
  concepts: testConcepts,
  qualifiers: testQualifiers,
  captions: [
    "recording of #{n}",
    "pull {n} demo",
    "pr-{n}-preview",
    "{n} - after the change",
  ],
  fileTitles: ["clip", "feature tour", "recording"],
  closers: ["Resolves", "resolved", "Close", "Fix"],
  rootUrl: [
    "Ready for review ({url}), the goal is to {ask}.",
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
    "Sharing a clip of the latest state, tell me if anything looks off.",
    "Mid-week update with a recording, comments appreciated.",
  ],
  replyUrl: ["diff for reference → {url}", "code is over at {url}"],
  asks: [
    "Works for me. Any chance we can {ask} as well?",
    "Small request: please make it possible to {ask}.",
    "Thoughts on letting people {ask}?",
  ],
  vagueAsks: [
    "Works for me. Any chance of a setting to turn it off?",
    "Small request: please check the error message wording.",
  ],
  acks: ["yep, putting that in", "makes sense, doing it now", "will do"],
  followUps: [
    "Another idea, move that option to the previous screen and fill it in automatically.",
    "Nit from my side: the copy is ambiguous and the default should follow the account settings.",
  ],
  thanks: ["great, thank you", "looks right now"],
  ticketBodies: [
    "Context: raised by support. {title}. Should be a small change.",
    "Tracking this from the planning doc: {title}. Needs a design pass first.",
  ],
  prBodyPlain: [
    "Summary: {pr}. Covered by new integration specs.",
    "Changes in this PR → {pr}. Docs updated.",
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
    "{url} looks adjacent, not the same issue",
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
