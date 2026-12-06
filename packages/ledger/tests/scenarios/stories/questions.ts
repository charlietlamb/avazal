import { Effect } from "effect";
import { openPull, requestReview } from "../harness/github-steps";
import { createIssue } from "../harness/linear-steps";
import { mention, say } from "../harness/slack-steps";
import type { Org } from "../harness/synthetic-org";

const RETRIES_PULL = "github:avazal/core/pull/1192";

export const halcyonAsked = (org: Org, day = 5) =>
  say(
    org,
    "ines",
    `${mention("charlie")} did Halcyon countersign the SSO renewal yet? Their CISO is asking.`,
    { in: "sales", at: { day, hour: 15 } }
  );

export const northwindAsked = (org: Org, day = 6) =>
  say(
    org,
    "maya",
    `${mention("charlie")} where are we on the Northwind SOC 2 report?`,
    { in: "support", at: { day, hour: 10 } }
  );

export const retriesReviewAsked = (org: Org, day = 7) =>
  Effect.gen(function* () {
    yield* createIssue(org, "acme", "priya", "dan", { day: day - 1, hour: 16 });
    yield* openPull(
      org,
      "retries",
      "dan",
      "Caps the Acme webhook retry backoff at one hour.\n\nFixes ENG-412",
      { day, hour: 11 }
    );
    yield* requestReview(org, "retries", "dan", "charlie", {
      day,
      hour: 11,
      minute: 2,
    });
    return RETRIES_PULL;
  });
