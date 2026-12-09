import { Effect } from "effect";
import { scenario } from "../catalogue/scenario";
import { createIssue } from "../harness/linear-steps";
import { unlink } from "../harness/link-steps";
import { mention, say } from "../harness/slack-steps";
import type { Org } from "../harness/synthetic-org";
import { boardOpenWork, boardOpenWorkRows } from "./board-open-work";
import {
  hooliReopened,
  hooliTold,
  initechRollingOut,
  umbrellaWontShip,
} from "./board-tells";
import { globexParked, globexShipped } from "./globex";
import { northwindAsked, retriesReviewAsked } from "./questions";

const halcyonParked = (org: Org) =>
  Effect.gen(function* () {
    const ask = yield* say(
      org,
      "ines",
      `${mention("charlie")} can you send Halcyon the countersigned SSO renewal? Their CISO is asking.`,
      { in: "sales", at: { day: 5, hour: 15 } }
    );
    yield* createIssue(org, "halcyon", "dan", "dan", { day: 5, hour: 16 });
    yield* say(org, "charlie", "Dan is renewing the Halcyon cert in ENG-415.", {
      in: "sales",
      at: { day: 5, hour: 17 },
      thread: ask,
    });
    return ask.subject;
  });

const acmeAsked = (org: Org) =>
  say(
    org,
    "maya",
    `${mention("charlie")} Acme says their webhook retries back off forever after an outage. Can we cap it?`,
    { in: "support", at: { day: 12, hour: 10 } }
  );

const routineAsked = (org: Org) =>
  say(
    org,
    "maya",
    `${mention("charlie")} no rush, can you update the handbook link for the new office?`,
    { in: "support", at: { day: 12, hour: 11 } }
  );

const unlinked = (org: Org) =>
  Effect.gen(function* () {
    const ask = yield* say(
      org,
      "priya",
      `${mention("charlie")} does the Globex export fix also cover their EU tenant?`,
      { in: "eng", at: { day: 9, hour: 14 } }
    );
    yield* say(org, "charlie", "Yes, same cursor bug as ENG-409.", {
      in: "eng",
      at: { day: 9, hour: 15 },
      thread: ask,
    });
    return ask.subject;
  });

const answeredByPriya = (org: Org) =>
  Effect.gen(function* () {
    const ask = yield* northwindAsked(org, 10);
    yield* say(
      org,
      "priya",
      "It's with the auditor, the final report lands Friday.",
      { in: "support", at: { day: 10, hour: 11 }, thread: ask }
    );
    return ask.subject;
  });

export const board = scenario({
  name: "board: every Inbox board state from raw events",
  story: (org) =>
    Effect.gen(function* () {
      const { ask: globex } = yield* globexParked(org);
      yield* globexShipped(org);
      const halcyon = yield* halcyonParked(org);
      const eu = yield* unlinked(org);
      const northwind = yield* answeredByPriya(org);
      const review = yield* retriesReviewAsked(org, 11);
      const acme = yield* acmeAsked(org);
      yield* routineAsked(org);
      const hooli = yield* hooliTold(org);
      const initech = yield* initechRollingOut(org);
      const umbrella = yield* umbrellaWontShip(org);
      const openWork = yield* boardOpenWork(org);
      return {
        ...openWork,
        globex: globex.subject,
        halcyon,
        eu,
        northwind,
        review,
        acme: acme.subject,
        hooli,
        initech,
        umbrella,
      };
    }),
  after: (org, { eu }) =>
    Effect.zipRight(unlink(org, eu, "charlie"), hooliReopened(org)),
  sees: (roots) => {
    const openWork = boardOpenWorkRows(roots);
    return {
      charlie: {
        needsYou: [
          ...openWork.actionable,
          {
            root: roots.review,
            reason: "review",
            shownAs: "decide",
            cause: "asked github.pull_request.review_requested",
            chain: "ENG-412",
          },
          {
            root: roots.umbrella,
            shownAs: "tell",
            cause: "finished wontShip",
            chain: "ENG-430",
          },
          {
            root: roots.initech,
            shownAs: "tell",
            cause: "finished rollingOut",
            chain: "ENG-427",
          },
          {
            root: roots.hooli,
            shownAs: "tell",
            cause: "reopened",
            chain: "ENG-424",
          },
          {
            root: roots.globex,
            shownAs: "tell",
            cause: "finished live",
            chain: "ENG-409",
          },
          { root: roots.eu, shownAs: "reply", cause: "unlinked ENG-409" },
          openWork.passive,
        ],
        waiting: [
          { root: roots.halcyon, chain: "ENG-415", cause: "resolved answered" },
        ],
        done: [{ root: roots.northwind, cause: "resolved teammate" }],
      },
    };
  },
});
