import { Effect } from "effect";
import {
  close,
  deploy,
  merge,
  openPull,
  requestReview,
  review,
} from "../harness/github-steps";
import { commentOn, createIssue, moveIssue } from "../harness/linear-steps";
import { mention, say } from "../harness/slack-steps";
import type { Org } from "../harness/synthetic-org";
import type { Posted } from "../org/slack-events";

export const GLOBEX_CHAIN = "ENG-409";

export const globexAsked = (org: Org) =>
  Effect.gen(function* () {
    const ask = yield* say(
      org,
      "maya",
      `${mention("charlie")} Globex says the CSV export drops every row past 10k. Can we fix it before their Friday close?`,
      { in: "support", at: { day: 1, hour: 9 } }
    );
    yield* createIssue(org, "globex", "dan", "dan", { day: 1, hour: 10 });
    return ask;
  });

export const globexParked = (org: Org) =>
  Effect.gen(function* () {
    const ask = yield* globexAsked(org);
    const answer = yield* say(
      org,
      "charlie",
      "Yes, Dan is on it in https://linear.app/avazal/issue/ENG-409",
      { in: "support", at: { day: 1, hour: 11 }, thread: ask }
    );
    return { ask, answer };
  });

const globexFixOpened = (org: Org) =>
  openPull(
    org,
    "exportFix",
    "dan",
    "Pages the export cursor instead of capping at 10k rows.\n\nFixes ENG-409",
    { day: 2, hour: 14 }
  );

const landFix = (org: Org) =>
  Effect.gen(function* () {
    yield* merge(org, "exportFix", "dan", { day: 3, hour: 10 });
    yield* moveIssue(org, "globex", "dan", "completed", {
      day: 3,
      hour: 10,
      minute: 1,
    });
  });

const deployFix = (org: Org) =>
  deploy(org, "exportFix", "dan", { day: 3, hour: 11 });

export const globexMerged = (org: Org) =>
  Effect.zipRight(globexFixOpened(org), landFix(org));

export const globexShipped = (org: Org) =>
  Effect.zipRight(globexMerged(org), deployFix(org));

export const globexReopened = (org: Org) =>
  moveIssue(org, "globex", "maya", "started", { day: 5, hour: 9 });

export const globexAbandoned = (org: Org) =>
  Effect.gen(function* () {
    yield* globexFixOpened(org);
    yield* close(org, "exportFix", "dan", { day: 3, hour: 10 });
    yield* moveIssue(org, "globex", "dan", "canceled", { day: 3, hour: 11 });
  });

export const globex = (org: Org) =>
  Effect.gen(function* () {
    const { ask, answer } = yield* globexParked(org);
    yield* commentOn(
      org,
      "globex",
      "dan",
      "Repro'd with Globex's 14k row export, the cursor stops at 10k.",
      { day: 2, hour: 11 }
    );
    yield* globexFixOpened(org);
    yield* requestReview(org, "exportFix", "dan", "charlie", {
      day: 2,
      hour: 14,
      minute: 5,
    });
    yield* review(org, "exportFix", "charlie", "approved", { day: 3, hour: 9 });
    yield* landFix(org);
    yield* deployFix(org);
    return { ask, answer };
  });

export const toldMaya = (org: Org, ask: Posted) =>
  say(
    org,
    "charlie",
    "Globex: the export fix is live, rows past 10k are back.",
    { in: "support", at: { day: 4, hour: 9 }, thread: ask }
  );
