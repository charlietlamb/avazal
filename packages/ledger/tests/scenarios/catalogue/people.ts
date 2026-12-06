import { Effect } from "effect";
import { mention, say } from "../harness/slack-steps";
import { confirm } from "../harness/synthetic-org";
import { GLOBEX_CHAIN, globexParked, globexShipped } from "../stories/globex";
import {
  halcyonAsked,
  northwindAsked,
  retriesReviewAsked,
} from "../stories/questions";
import { globexPark, halcyonAsk } from "../stories/roots";
import { type Scenario, scenario } from "./scenario";

export const people: readonly Scenario[] = [
  scenario({
    name: "order: Decide, then Tell, then Reply newest first",
    story: (org) =>
      Effect.gen(function* () {
        const { ask: globex } = yield* globexParked(org);
        yield* globexShipped(org);
        const halcyon = yield* halcyonAsked(org, 5);
        const northwind = yield* northwindAsked(org, 6);
        const pull = yield* retriesReviewAsked(org, 7);
        return {
          globex: globex.subject,
          halcyon: halcyon.subject,
          northwind: northwind.subject,
          pull,
        };
      }),
    sees: (roots) => ({
      charlie: {
        needsYou: [
          { root: roots.pull, shownAs: "decide" },
          { root: roots.globex, shownAs: "tell", news: "live" },
          { root: roots.northwind, shownAs: "reply" },
          { root: roots.halcyon, shownAs: "reply" },
        ],
      },
    }),
  }),
  scenario({
    name: "visibility: another member never sees your items",
    story: halcyonAsk,
    sees: ({ ask }) => ({
      charlie: { needsYou: [{ root: ask, shownAs: "reply" }] },
      ines: { needsYou: [] },
      maya: { needsYou: [] },
      dan: { needsYou: [] },
      priya: { needsYou: [] },
    }),
  }),
  scenario({
    name: "visibility: one person's marks never change another's view",
    story: (org) =>
      Effect.map(
        say(
          org,
          "maya",
          `${mention("charlie")} ${mention("priya")} can one of you send Northwind the SOC 2 bridge letter?`,
          { in: "support", at: { day: 6, hour: 10 } }
        ),
        (ask) => ({ ask: ask.subject })
      ),
    marks: ({ ask }) => [{ who: "charlie", root: ask, mark: "done" }],
    sees: ({ ask }) => ({
      charlie: { needsYou: [], done: [ask] },
      priya: { needsYou: [{ root: ask, shownAs: "reply" }] },
    }),
  }),
  scenario({
    name: "visibility: chain Waiting rows ignore marks",
    story: globexPark,
    marks: ({ ask }) => [{ who: "charlie", root: ask, mark: "done" }],
    sees: ({ ask }) => ({ charlie: { needsYou: [], done: [ask] } }),
    waiting: ({ ask }) => ({
      chain: GLOBEX_CHAIN,
      rows: [{ addressee: "charlie", root: ask }],
    }),
  }),
  scenario({
    name: "identity: a Slack account confirmed later lights up its asks",
    org: { unconfirmed: ["charlie"] },
    story: halcyonAsk,
    after: (org) => confirm(org, ["charlie"]),
    sees: ({ ask }) => ({
      charlie: { needsYou: [{ root: ask, shownAs: "reply" }] },
    }),
  }),
  scenario({
    name: "replay: rebuilding the projection keeps every ask id",
    replay: true,
    story: (org) =>
      Effect.gen(function* () {
        const { ask } = yield* globexParked(org);
        const halcyon = yield* halcyonAsked(org);
        const pull = yield* retriesReviewAsked(org);
        return { ask: ask.subject, halcyon: halcyon.subject, pull };
      }),
    sees: ({ halcyon, pull }) => ({
      charlie: {
        needsYou: [
          { root: pull, shownAs: "decide" },
          { root: halcyon, shownAs: "reply" },
        ],
      },
    }),
  }),
];
