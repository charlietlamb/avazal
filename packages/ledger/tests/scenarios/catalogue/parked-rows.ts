import { Effect } from "effect";
import { decide } from "../harness/link-steps";
import { say } from "../harness/slack-steps";
import type { Org } from "../harness/synthetic-org";
import {
  GLOBEX_CHAIN,
  globexParked,
  globexReopened,
  globexShipped,
  toldMaya,
} from "../stories/globex";
import { halcyonAsked } from "../stories/questions";
import { globexPark } from "../stories/roots";
import { doneFor, type Scenario, scenario } from "./scenario";

const toldAfterShipping = (org: Org) =>
  Effect.gen(function* () {
    const { ask } = yield* globexParked(org);
    yield* globexShipped(org);
    yield* toldMaya(org, ask);
    return { ask: ask.subject };
  });

export const parkedRows: readonly Scenario[] = [
  scenario({
    name: "row 8: a question the addressee answered, done",
    story: (org) =>
      Effect.gen(function* () {
        const ask = yield* halcyonAsked(org);
        yield* say(
          org,
          "charlie",
          "Yes, their CISO countersigned on Tuesday.",
          {
            in: "sales",
            at: { day: 5, hour: 16 },
            thread: ask,
          }
        );
        return { ask: ask.subject };
      }),
    sees: ({ ask }) => ({ charlie: doneFor(ask, "none") }),
  }),
  scenario({
    name: "row 9: a parked request whose thread was unlinked, No longer linked",
    story: globexPark,
    after: (org, { ask }) =>
      decide(org, {
        from: ask,
        to: "linear:ENG-409",
        rel: "discusses",
        tier: "rejected",
        by: "charlie",
      }),
    sees: ({ ask }) => ({
      charlie: {
        needsYou: [
          { root: ask, shownAs: "reply", cause: `unlinked ${GLOBEX_CHAIN}` },
        ],
      },
    }),
  }),
  scenario({
    name: "row 10: told, then the chain reopened, Tell again",
    story: toldAfterShipping,
    after: (org) => globexReopened(org),
    sees: ({ ask }) => ({
      charlie: {
        needsYou: [
          {
            root: ask,
            shownAs: "tell",
            cause: "reopened",
            chain: GLOBEX_CHAIN,
          },
        ],
      },
    }),
  }),
  scenario({
    name: "row 11: a parked request told after the finish, done",
    story: toldAfterShipping,
    sees: ({ ask }) => ({ charlie: doneFor(ask, "none") }),
  }),
  scenario({
    name: "row 12: a parked request whose chain shipped, Tell is live",
    story: (org) => Effect.tap(globexPark(org), () => globexShipped(org)),
    sees: ({ ask }) => ({
      charlie: {
        needsYou: [
          {
            root: ask,
            shownAs: "tell",
            cause: "finished live",
            chain: GLOBEX_CHAIN,
          },
        ],
      },
    }),
  }),
  scenario({
    name: "row 13: a parked request on an open chain, Waiting",
    story: globexPark,
    sees: ({ ask }) => ({
      charlie: {
        needsYou: [],
        waiting: [
          { root: ask, chain: GLOBEX_CHAIN, cause: "resolved answered" },
        ],
      },
    }),
    waiting: ({ ask }) => ({
      chain: GLOBEX_CHAIN,
      rows: [{ addressee: "charlie", root: ask }],
    }),
  }),
];
