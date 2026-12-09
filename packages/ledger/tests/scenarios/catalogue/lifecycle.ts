import { Effect } from "effect";
import { openPull } from "../harness/github-steps";
import { createIssue } from "../harness/linear-steps";
import { decide } from "../harness/link-steps";
import { botSay, edit, erase, mention, say } from "../harness/slack-steps";
import { tsOf } from "../org/slack-events";
import { GLOBEX_CHAIN } from "../stories/globex";
import { halcyonAsked } from "../stories/questions";
import { globexPark, halcyonAsk } from "../stories/roots";
import { doneFor, type Scenario, scenario } from "./scenario";

const nothing = () => ({ charlie: { needsYou: [], done: [] } });

export const lifecycle: readonly Scenario[] = [
  scenario({
    name: "a deleted message hides its ask",
    story: (org) =>
      Effect.gen(function* () {
        const ask = yield* halcyonAsked(org);
        yield* erase(org, ask, {
          in: "sales",
          at: { day: 5, hour: 15, minute: 2 },
        });
        return { ask: ask.subject };
      }),
    sees: nothing,
  }),
  scenario({
    name: "an edit never asks again",
    story: (org) =>
      Effect.gen(function* () {
        const ask = yield* halcyonAsked(org);
        yield* say(org, "charlie", "Countersigned yesterday.", {
          in: "sales",
          at: { day: 5, hour: 16 },
          thread: ask,
        });
        yield* edit(org, ask, `${ask.text} (asking for the renewal call)`, {
          in: "sales",
          at: { day: 5, hour: 17 },
        });
        return { ask: ask.subject };
      }),
    sees: ({ ask }) => ({ charlie: doneFor(ask, "resolved answered") }),
  }),
  scenario({
    name: "a self-mention makes no ask",
    story: (org) =>
      Effect.as(
        say(
          org,
          "charlie",
          `${mention("charlie")} note to self: renew the Halcyon cert`,
          { in: "sales", at: { day: 4 } }
        ),
        {}
      ),
    sees: nothing,
  }),
  scenario({
    name: "a bot mention makes no ask",
    story: (org) =>
      Effect.as(
        botSay(
          org,
          `${mention("charlie")} production deploy of #1187 is waiting for approval`,
          { in: "eng", at: { day: 4 } }
        ),
        {}
      ),
    sees: nothing,
  }),
  scenario({
    name: "a second ask in the thread bumps the one item",
    story: (org) =>
      Effect.gen(function* () {
        const ask = yield* halcyonAsked(org);
        yield* say(
          org,
          "ines",
          `${mention("charlie")} any news? They're chasing again.`,
          { in: "sales", at: { day: 7, hour: 9 }, thread: ask }
        );
        return { ask: ask.subject };
      }),
    sees: ({ ask }) => ({
      charlie: { needsYou: [{ root: ask, shownAs: "reply" }] },
    }),
  }),
  scenario({
    name: "a snooze ends when its time passes",
    story: halcyonAsk,
    marks: ({ ask }) => [
      { who: "charlie", root: ask, mark: { snoozeHours: 4 } },
    ],
    hoursLater: 5,
    sees: ({ ask }) => ({
      charlie: { needsYou: [{ root: ask, shownAs: "reply" }] },
    }),
  }),
  scenario({
    name: "a bump after done brings the item back",
    story: halcyonAsk,
    marks: ({ ask }) => [{ who: "charlie", root: ask, mark: "done" }],
    after: (org, { ask }) =>
      say(
        org,
        "ines",
        `${mention("charlie")} sorry, one more: can you send the signed copy?`,
        {
          in: "sales",
          at: { day: 9 },
          thread: { ts: tsOf(ask) },
        }
      ),
    sees: ({ ask }) => ({
      charlie: { needsYou: [{ root: ask, shownAs: "reply" }] },
    }),
  }),
  scenario({
    name: "chain merge keeps the parked request waiting",
    story: (org) =>
      Effect.gen(function* () {
        const roots = yield* globexPark(org);
        yield* createIssue(org, "paging", "dan", "dan", { day: 2, hour: 9 });
        yield* openPull(org, "pagingFix", "dan", "Fixes ENG-421", {
          day: 2,
          hour: 14,
        });
        return roots;
      }),
    after: (org) =>
      decide(org, {
        from: "github:avazal/core/pull/1201",
        to: "linear:ENG-409",
        rel: "implements",
        tier: "confirmed",
        by: "dan",
      }),
    sees: ({ ask }) => ({
      charlie: { needsYou: [], waiting: [{ root: ask, chain: GLOBEX_CHAIN }] },
    }),
  }),
];
