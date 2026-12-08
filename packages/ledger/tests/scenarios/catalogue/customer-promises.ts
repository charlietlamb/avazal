import { Effect } from "effect";
import { deploy, openPull } from "../harness/github-steps";
import { botSay, mention, say } from "../harness/slack-steps";
import type { Org } from "../harness/synthetic-org";
import type { Posted } from "../org/slack-events";
import { globexAsked, globexMerged } from "../stories/globex";
import { retriesReviewAsked } from "../stories/questions";
import { scenario } from "./scenario";

const promised = (org: Org) =>
  Effect.gen(function* () {
    const ask = yield* globexAsked(org);
    yield* say(
      org,
      "charlie",
      "I’ll update Globex when the export fix is live. https://linear.app/avazal/issue/ENG-409",
      { in: "support", at: { day: 1, hour: 11 }, thread: ask }
    );
    yield* say(
      org,
      "maya",
      `${mention("charlie")} Globex says the CSV export drops rows. Can you check when we can tell them it's fixed?`,
      { in: "support", at: { day: 2, hour: 9 }, thread: ask }
    );
    return ask;
  });

const mergedAndNudged = (org: Org, ask: Posted) =>
  Effect.gen(function* () {
    yield* globexMerged(org);
    yield* say(
      org,
      "maya",
      `${mention("charlie")} Globex says the CSV export still needs an update. Can you check in with them?`,
      { in: "support", at: { day: 3, hour: 10, minute: 30 }, thread: ask }
    );
  });

const notProduction = (org: Org) =>
  Effect.gen(function* () {
    yield* deploy(
      org,
      "exportFix",
      { day: 3, hour: 12 },
      { environment: "Staging" }
    );
    yield* deploy(org, "exportFix", { day: 3, hour: 13 }, { state: "failure" });
    yield* botSay(
      org,
      "Deployed to production successfully https://github.com/avazal/core/pull/1187",
      { in: "shipped", at: { day: 3, hour: 14 } }
    );
    yield* openPull(org, "retries", "dan", "Fix Acme webhooks", {
      day: 3,
      hour: 14,
    });
    yield* deploy(org, "retries", { day: 3, hour: 15 });
  });

export const customerPromise = (
  state: "waiting" | "needsYou" | "done",
  confirmed = true
) =>
  scenario({
    name: `customer promise: ${confirmed ? state : "unconfirmed addressee"}`,
    ...(confirmed ? {} : { org: { unconfirmed: ["charlie"] } }),
    story: (org) =>
      Effect.gen(function* () {
        const ask = yield* promised(org);
        yield* mergedAndNudged(org, ask);
        yield* notProduction(org);
        if (state !== "waiting") {
          const update =
            "Hi Globex, the export fix is live and all rows are back.";
          const where = {
            in: "support",
            at: { day: 4, hour: 9 },
            thread: ask,
          } as const;
          yield* say(org, "charlie", update, { in: "eng", at: where.at });
          yield* say(org, "charlie", "Thanks, I’ll let them know.", where);
          yield* say(org, "charlie", "Internal FYI: deploy is green.", where);
          yield* botSay(org, update, where);
          yield* say(org, "dan", update, where);
          if (state === "done") {
            yield* say(org, "charlie", update, where);
            yield* org.transport.settle;
          }
          yield* deploy(
            org,
            "exportFix",
            { day: 3, hour: 11 },
            { retry: true }
          );
        }
        return { ask: ask.subject };
      }),
    sees: ({ ask }) => ({
      charlie: {
        waiting: confirmed && state === "waiting" ? [{ root: ask }] : [],
        needsYou:
          confirmed && state === "needsYou"
            ? [{ root: ask, shownAs: "tell", cause: "finished live" }]
            : [],
        done: confirmed && state === "done" ? [{ root: ask }] : [],
      },
      dan: { needsYou: [], waiting: [], done: [] },
    }),
  });

export const customerPromises = [
  customerPromise("waiting"),
  customerPromise("needsYou"),
  customerPromise("done"),
  customerPromise("needsYou", false),
];

export const customerFollowUpOrder = scenario({
  name: "customer follow-up ranks ahead of routine asks across cursor pages",
  story: (org) =>
    Effect.gen(function* () {
      const ask = yield* promised(org);
      yield* mergedAndNudged(org, ask);
      yield* deploy(org, "exportFix", { day: 3, hour: 11 });
      const review = yield* retriesReviewAsked(org);
      return { ask: ask.subject, review };
    }),
  sees: ({ ask, review }) => ({
    charlie: {
      needsYou: [
        { root: ask, shownAs: "tell", cause: "finished live" },
        { root: review, shownAs: "decide" },
      ],
      waiting: [],
      done: [],
    },
  }),
});
