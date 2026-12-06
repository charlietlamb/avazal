import { Effect } from "effect";
import { mention, say } from "../harness/slack-steps";
import type { Org } from "../harness/synthetic-org";
import { daysAgo } from "../harness/timeline";
import { halcyonAsk } from "../stories/roots";
import { type Scenario, scenario } from "./scenario";

const threadAsk = (org: Org) =>
  Effect.gen(function* () {
    const root = yield* say(
      org,
      "charlie",
      "Halcyon SSO renewal: I'll chase their CISO this week.",
      { in: "sales", at: { day: 3, hour: 9 } }
    );
    yield* say(org, "ines", "Did they sign the order form too?", {
      in: "sales",
      at: { day: 3, hour: 10 },
      thread: root,
    });
    return { ask: root.subject };
  });

const mentionAndThread = (org: Org) =>
  Effect.gen(function* () {
    const mentioned = yield* halcyonAsk(org);
    const threaded = yield* threadAsk(org);
    return { mentioned: mentioned.ask, threaded: threaded.ask };
  });

export const judgeModes: readonly Scenario[] = [
  scenario({
    name: "a thread reply to your post asks you when judged an ask",
    story: threadAsk,
    sees: ({ ask }) => ({
      charlie: { needsYou: [{ root: ask, shownAs: "reply" }] },
    }),
  }),
  ...(["off", "safeguard"] as const).map((judge) =>
    scenario({
      name: `judge ${judge}: a mention still asks and a thread reply does not`,
      judge,
      story: mentionAndThread,
      sees: ({ mentioned }) => ({
        charlie: { needsYou: [{ root: mentioned, shownAs: "reply" }] },
      }),
    })
  ),
  scenario({
    name: "the 30-day window: an ask from 31 days ago is not listed",
    story: (org) =>
      Effect.gen(function* () {
        const old = yield* say(
          org,
          "ines",
          `${mention("charlie")} can you send Halcyon last year's SSO invoice?`,
          { in: "sales", at: daysAgo(31) }
        );
        const recent = yield* halcyonAsk(org);
        return { old: old.subject, recent: recent.ask };
      }),
    sees: ({ recent }) => ({
      charlie: { needsYou: [{ root: recent, shownAs: "reply" }] },
    }),
  }),
];
