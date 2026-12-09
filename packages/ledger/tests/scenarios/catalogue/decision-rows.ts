import { Effect } from "effect";
import { review } from "../harness/github-steps";
import { globexShipped } from "../stories/globex";
import { globexAsk, halcyonAsk, retriesReview } from "../stories/roots";
import { doneFor, type Scenario, scenario } from "./scenario";

const marked = (
  name: string,
  mark: "done" | "not_ask" | "not_mine",
  done: boolean
) =>
  scenario({
    name,
    story: halcyonAsk,
    marks: ({ ask }) => [{ who: "charlie", root: ask, mark }],
    sees: ({ ask }) => ({
      charlie: { needsYou: [], done: done ? [{ root: ask }] : [] },
    }),
  });

export const decisionRows: readonly Scenario[] = [
  marked("row 1: marked not an ask, hidden", "not_ask", false),
  marked("row 1: marked not mine, hidden", "not_mine", false),
  marked("row 2: marked done after the latest ask, done", "done", true),
  scenario({
    name: "row 3: snoozed past now, hidden",
    story: halcyonAsk,
    marks: ({ ask }) => [
      { who: "charlie", root: ask, mark: { snoozeHours: 4 } },
    ],
    sees: () => ({ charlie: { needsYou: [], done: [] } }),
  }),
  scenario({
    name: "row 4: a review request answered by a review, done",
    story: retriesReview,
    after: (org) =>
      review(org, "retries", "charlie", "approved", { day: 8, hour: 9 }),
    sees: ({ pull }) => ({ charlie: doneFor(pull, "resolved answered") }),
  }),
  scenario({
    name: "row 5: an open review request, Decide",
    story: retriesReview,
    sees: ({ pull }) => ({
      charlie: {
        needsYou: [
          {
            root: pull,
            shownAs: "decide",
            cause: "asked github.pull_request.review_requested",
            chain: "ENG-412",
          },
        ],
      },
    }),
  }),
  scenario({
    name: "row 6: an unanswered ask whose chain finished, done",
    story: (org) => Effect.tap(globexAsk(org), () => globexShipped(org)),
    sees: ({ ask }) => ({ charlie: doneFor(ask, "finished rollingOut") }),
  }),
  scenario({
    name: "row 7: an unanswered mention, Reply",
    story: halcyonAsk,
    sees: ({ ask }) => ({
      charlie: {
        needsYou: [
          { root: ask, shownAs: "reply", cause: "asked slack.message.posted" },
        ],
      },
    }),
  }),
];
