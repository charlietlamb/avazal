import { Effect } from "effect";
import {
  close,
  merge,
  requestReview,
  review,
  unrequestReview,
} from "../harness/github-steps";
import { mention, say } from "../harness/slack-steps";
import type { Org } from "../harness/synthetic-org";
import type { Who } from "../org/cast";
import { northwindAsked } from "../stories/questions";
import { retriesReview } from "../stories/roots";
import { doneFor, type Scenario, type Step, scenario } from "./scenario";

const at = { day: 8, hour: 9 };

const onReview = (
  name: string,
  act: (org: Org) => Step<unknown>,
  cause?: string
) =>
  scenario({
    name,
    story: retriesReview,
    after: act,
    sees: ({ pull }) => ({
      charlie:
        cause === undefined
          ? { needsYou: [{ root: pull, shownAs: "decide" }] }
          : doneFor(pull, cause),
      dan: { needsYou: [] },
    }),
  });

const northwindThen = (who: Who, text: string) => (org: Org) =>
  Effect.gen(function* () {
    const ask = yield* northwindAsked(org);
    yield* say(org, who, text, {
      in: "support",
      at: { day: 6, hour: 11 },
      thread: ask,
    });
    return { ask: ask.subject };
  });

const onThread = (name: string, who: Who, text: string, cause?: string) =>
  scenario({
    name,
    story: northwindThen(who, text),
    sees: ({ ask }) => ({
      charlie:
        cause === undefined
          ? { needsYou: [{ root: ask, shownAs: "reply" }] }
          : doneFor(ask, cause),
      priya: { needsYou: [] },
    }),
  });

export const resolveCues: readonly Scenario[] = [
  onThread(
    "resolve: the addressee answers in the thread",
    "charlie",
    "Auditor signed it off, sending the PDF today.",
    "none"
  ),
  onThread(
    "resolve: a teammate's answer judged answers",
    "priya",
    "It's with the auditor, the final report lands Friday.",
    "resolved teammate"
  ),
  onThread(
    "resolve: a teammate's aside judged not an answer keeps the Reply",
    "priya",
    `+1, also curious ${mention("dan")}`
  ),
  onThread(
    "resolve: the asker withdraws, judged withdraws",
    "maya",
    "Never mind, sorted it with Priya.",
    "resolved withdrawn"
  ),
  onThread(
    "resolve: the asker's follow-up judged not a withdrawal keeps the Reply",
    "maya",
    "Still need this before their Friday call."
  ),
  onReview(
    "resolve: an approving review",
    (org) => review(org, "retries", "charlie", "approved", at),
    "none"
  ),
  onReview(
    "resolve: a review requesting changes",
    (org) => review(org, "retries", "charlie", "changes_requested", at),
    "none"
  ),
  onReview(
    "resolve: a review comment",
    (org) => review(org, "retries", "charlie", "commented", at),
    "none"
  ),
  onReview("resolve: a review by someone else keeps the Decide", (org) =>
    review(org, "retries", "priya", "approved", at)
  ),
  onReview(
    "resolve: the pull request merged by its author",
    (org) => merge(org, "retries", "dan", at),
    "none"
  ),
  onReview(
    "resolve: the pull request closed",
    (org) => close(org, "retries", "dan", at),
    "none"
  ),
  onReview(
    "resolve: the review request removed",
    (org) => unrequestReview(org, "retries", "dan", "charlie", at),
    "resolved withdrawn"
  ),
  onReview(
    "resolve: another reviewer's request removed keeps the Decide",
    (org) =>
      Effect.zipRight(
        requestReview(org, "retries", "dan", "priya", at),
        unrequestReview(org, "retries", "dan", "priya", { ...at, minute: 5 })
      )
  ),
];
