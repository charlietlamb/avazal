import { Effect } from "effect";
import { close, deploy, requestReview, review } from "../harness/github-steps";
import { commentOn, moveIssue } from "../harness/linear-steps";
import { say } from "../harness/slack-steps";
import type { Org } from "../harness/synthetic-org";
import type { Posted } from "../org/slack-events";
import { askedOn, fixOpened, landed, type Parking, parkedOn } from "./parked";

export const GLOBEX_CHAIN = "ENG-409";

const GLOBEX: Parking = {
  asker: "maya",
  day: 1,
  in: "support",
  issue: "globex",
  text: "Globex says the CSV export drops every row past 10k. Can we fix it before their Friday close?",
};

export const globexAsked = (org: Org) => askedOn(org, GLOBEX);

export const globexParked = (org: Org) => parkedOn(org, GLOBEX);

const globexFixOpened = (org: Org) =>
  fixOpened(
    org,
    "exportFix",
    "globex",
    "Pages the export cursor instead of capping at 10k rows.",
    { day: 2, hour: 14 }
  );

const landFix = (org: Org) =>
  landed(org, "exportFix", "globex", { day: 3, hour: 10 });

const deployFix = (org: Org) => deploy(org, "exportFix", { day: 3, hour: 11 });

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
