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
import { issues, type Who } from "../org/cast";
import { northwindAsked } from "../stories/questions";
import { retriesReview } from "../stories/roots";
import { doneFor, type Scenario, type Step, scenario } from "./scenario";

const at = { day: 8, hour: 9 };

type AuthorState = "openPr" | "changesRequested" | "merged" | "closed";

const authorView = (root: string, state: AuthorState) => {
  const row = { root, chain: issues.acme.key, reason: "pr" } as const;
  if (state === "merged" || state === "closed") {
    return {
      needsYou: [],
      waiting: [],
      done: [
        {
          ...row,
          cause:
            state === "merged" ? "resolved answered" : "resolved withdrawn",
        },
      ],
    };
  }
  return {
    needsYou: [
      {
        ...row,
        action: state,
        shownAs: "decide" as const,
        cause:
          state === "openPr"
            ? "asked github.pull_request.opened"
            : "asked github.review.changes_requested",
      },
    ],
    waiting: [],
    done: [],
  };
};

export const onReview = (
  name: string,
  act: (org: Org) => Step<unknown>,
  cause?: string,
  author: AuthorState = "openPr"
) =>
  scenario({
    name,
    story: retriesReview,
    after: act,
    sees: ({ pull }) => ({
      charlie:
        cause === undefined
          ? { needsYou: [{ root: pull, reason: "review", shownAs: "decide" }] }
          : doneFor(pull, cause),
      dan: authorView(pull, author),
    }),
  });

export const replies = {
  addressee: {
    who: "charlie",
    text: "Auditor signed it off, sending the PDF today.",
  },
  teammate: {
    who: "priya",
    text: "It's with the auditor, the final report lands Friday.",
  },
  asker: { who: "maya", text: "Never mind, sorted it with Priya." },
} as const satisfies Record<string, { who: Who; text: string }>;

const northwindThen = (who: Who, text: string, app?: string) => (org: Org) =>
  Effect.gen(function* () {
    const ask = yield* northwindAsked(org);
    yield* say(org, who, text, {
      in: "support",
      at: { day: 6, hour: 11 },
      thread: ask,
      app,
    });
    return { ask: ask.subject };
  });

export const onThread = (
  name: string,
  who: Who,
  text: string,
  cause?: string,
  app?: string
) =>
  scenario({
    name,
    story: northwindThen(who, text, app),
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
    replies.addressee.who,
    replies.addressee.text,
    "resolved answered"
  ),
  onThread(
    "resolve: a teammate's answer judged answers",
    replies.teammate.who,
    replies.teammate.text,
    "resolved teammate"
  ),
  onThread(
    "resolve: a teammate's aside judged not an answer keeps the Reply",
    "priya",
    `+1, also curious ${mention("dan")}`
  ),
  onThread(
    "resolve: the asker withdraws, judged withdraws",
    replies.asker.who,
    replies.asker.text,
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
    "resolved answered"
  ),
  onReview(
    "resolve: a review requesting changes",
    (org) => review(org, "retries", "charlie", "changes_requested", at),
    "resolved answered",
    "changesRequested"
  ),
  onReview(
    "resolve: a review comment",
    (org) => review(org, "retries", "charlie", "commented", at),
    "resolved answered"
  ),
  onReview("resolve: a review by someone else keeps the Decide", (org) =>
    review(org, "retries", "priya", "approved", at)
  ),
  onReview(
    "resolve: the pull request merged by its author",
    (org) => merge(org, "retries", "dan", at),
    "resolved answered",
    "merged"
  ),
  onReview(
    "resolve: the pull request closed unmerged withdraws it",
    (org) => close(org, "retries", "dan", at),
    "resolved withdrawn",
    "closed"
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
