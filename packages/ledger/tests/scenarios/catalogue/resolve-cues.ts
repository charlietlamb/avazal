import { Effect } from "effect";
import { close, merge, review, unrequestReview } from "../harness/github-steps";
import { mention, say } from "../harness/slack-steps";
import type { Org } from "../harness/synthetic-org";
import { northwindAsked } from "../stories/questions";
import { retriesReview } from "../stories/roots";
import { type Scenario, type Step, scenario } from "./scenario";

const at = { day: 8, hour: 9 };

const decided = (name: string, decide: (org: Org) => Step<unknown>) =>
  scenario({
    name,
    story: retriesReview,
    after: decide,
    sees: ({ pull }) => ({
      charlie: { needsYou: [], done: [pull] },
      dan: { needsYou: [] },
    }),
  });

const northwindThen =
  (who: "charlie" | "priya" | "maya", text: string) => (org: Org) =>
    Effect.gen(function* () {
      const ask = yield* northwindAsked(org);
      yield* say(org, who, text, {
        in: "support",
        at: { day: 6, hour: 11 },
        thread: ask,
      });
      return { ask: ask.subject };
    });

export const resolveCues: readonly Scenario[] = [
  scenario({
    name: "resolve: the addressee answers in the thread",
    story: northwindThen(
      "charlie",
      "Auditor signed it off, sending the PDF today."
    ),
    sees: ({ ask }) => ({ charlie: { needsYou: [], done: [ask] } }),
  }),
  scenario({
    name: "resolve: a teammate's answer judged answers",
    story: northwindThen(
      "priya",
      "It's with the auditor, the final report lands Friday."
    ),
    sees: ({ ask }) => ({
      charlie: { needsYou: [], done: [ask] },
      priya: { needsYou: [] },
    }),
  }),
  scenario({
    name: "resolve: a teammate's aside judged not an answer keeps the Reply",
    story: northwindThen("priya", `+1, also curious ${mention("dan")}`),
    sees: ({ ask }) => ({
      charlie: { needsYou: [{ root: ask, shownAs: "reply" }] },
    }),
  }),
  scenario({
    name: "resolve: the asker withdraws, judged withdraws",
    story: northwindThen("maya", "Never mind, sorted it with Priya."),
    sees: ({ ask }) => ({ charlie: { needsYou: [], done: [ask] } }),
  }),
  decided("resolve: an approving review", (org) =>
    review(org, "retries", "charlie", "approved", at)
  ),
  decided("resolve: a review requesting changes", (org) =>
    review(org, "retries", "charlie", "changes_requested", at)
  ),
  decided("resolve: a review comment", (org) =>
    review(org, "retries", "charlie", "commented", at)
  ),
  decided("resolve: the pull request merged by its author", (org) =>
    merge(org, "retries", "dan", at)
  ),
  decided("resolve: the pull request closed", (org) =>
    close(org, "retries", "dan", at)
  ),
  decided("resolve: the review request removed", (org) =>
    unrequestReview(org, "retries", "dan", "charlie", at)
  ),
];
