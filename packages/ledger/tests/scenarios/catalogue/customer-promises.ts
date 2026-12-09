import { Effect } from "effect";
import { deploy, openPull } from "../harness/github-steps";
import { botSay, erase, mention, say } from "../harness/slack-steps";
import type { Org } from "../harness/synthetic-org";
import { pulls, REPO } from "../org/cast";
import type { Posted } from "../org/slack-events";
import {
  GLOBEX_CHAIN,
  globexAsked,
  globexMerged,
  globexShipped,
} from "../stories/globex";
import { retriesReviewAsked } from "../stories/questions";
import { replies } from "./resolve-cues";
import { scenario } from "./scenario";

const promiseUpdate = (org: Org, ask: Posted) =>
  say(
    org,
    "charlie",
    "I’ll update Globex when the export fix is live. https://linear.app/avazal/issue/ENG-409",
    { in: "support", at: { day: 1, hour: 11 }, thread: ask }
  );

const promised = (org: Org) =>
  Effect.gen(function* () {
    const ask = yield* globexAsked(org);
    yield* promiseUpdate(org, ask);
    yield* say(
      org,
      "maya",
      `${mention("charlie")} Globex says the CSV export drops rows. Can you check when we can tell them it's fixed?`,
      { in: "support", at: { day: 2, hour: 9 }, thread: ask }
    );
    return ask;
  });

const nudge = (org: Org, ask: Posted, day = 3) =>
  say(
    org,
    "maya",
    `${mention("charlie")} Globex says the CSV export still needs an update. Can you check in with them?`,
    { in: "support", at: { day, hour: 10, minute: 30 }, thread: ask }
  );

const mergedAndNudged = (org: Org, ask: Posted) =>
  Effect.zipRight(globexMerged(org), nudge(org, ask));

const delivered = "Hi Globex, the export fix is live and all rows are back.";

const exportFix = `github:${REPO}/pull/${pulls.exportFix.number}`;
const retries = `github:${REPO}/pull/${pulls.retries.number}`;

const danAfterExportMerge = (mergedPull: string, openPull?: string) => ({
  needsYou:
    openPull === undefined
      ? []
      : [
          {
            root: openPull,
            chain: `core#${pulls.retries.number}`,
            reason: "pr" as const,
            shownAs: "decide" as const,
            action: "openPr" as const,
            cause: "asked github.pull_request.opened",
          },
        ],
  waiting: [],
  done: [
    {
      root: mergedPull,
      chain: GLOBEX_CHAIN,
      reason: "pr" as const,
      cause: "resolved answered",
    },
  ],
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
          const where = {
            in: "support",
            at: { day: 4, hour: 9 },
            thread: ask,
          } as const;
          yield* say(org, "charlie", delivered, { in: "eng", at: where.at });
          yield* say(org, "charlie", "Thanks, I’ll let them know.", where);
          yield* say(org, "charlie", "Internal FYI: deploy is green.", where);
          yield* botSay(org, delivered, where);
          yield* say(org, "dan", delivered, where);
          if (state === "done") {
            yield* say(org, "charlie", delivered, where);
            yield* org.transport.settle;
          }
          yield* deploy(
            org,
            "exportFix",
            { day: 3, hour: 11 },
            { retry: true }
          );
        }
        return { ask: ask.subject, exportFix, retries };
      }),
    sees: ({ ask, exportFix, retries }) => ({
      charlie: {
        waiting: confirmed && state === "waiting" ? [{ root: ask }] : [],
        needsYou:
          confirmed && state === "needsYou"
            ? [{ root: ask, shownAs: "tell", cause: "finished live" }]
            : [],
        done: confirmed && state === "done" ? [{ root: ask }] : [],
      },
      dan: danAfterExportMerge(exportFix, retries),
    }),
  });

export const lateCustomerPromise = scenario({
  name: "customer promise: waiting when the original promise arrives after the nudge",
  story: (org) =>
    Effect.gen(function* () {
      const ask = yield* globexAsked(org);
      yield* mergedAndNudged(org, ask);
      yield* org.transport.settle;
      yield* promiseUpdate(org, ask);
      return { ask: ask.subject, exportFix };
    }),
  sees: ({ ask, exportFix }) => ({
    charlie: { waiting: [{ root: ask }], needsYou: [], done: [] },
    dan: danAfterExportMerge(exportFix),
  }),
});

const supersededCustomerPromise = (ending: "withdrawn" | "deleted") =>
  scenario({
    name: `customer promise: a late promise cannot override a ${ending} message`,
    story: (org) =>
      Effect.gen(function* () {
        const ask = yield* globexAsked(org);
        yield* mergedAndNudged(org, ask);
        if (ending === "withdrawn") {
          yield* say(org, replies.asker.who, replies.asker.text, {
            in: "support",
            at: { day: 3, hour: 12 },
            thread: ask,
          });
        }
        yield* org.transport.settle;
        const promise = yield* promiseUpdate(org, ask);
        if (ending === "deleted") {
          yield* org.transport.settle;
          yield* erase(org, promise, {
            in: "support",
            at: { day: 3, hour: 13 },
          });
        }
        return { ask: ask.subject };
      }),
    sees: ({ ask }) => ({
      charlie: {
        waiting: [],
        needsYou: ending === "deleted" ? [{ root: ask, shownAs: "reply" }] : [],
        done:
          ending === "withdrawn"
            ? [{ root: ask, cause: "resolved withdrawn" }]
            : [],
      },
    }),
  });

export const lateCustomerReply = (
  delivery: "replyOnly" | "both" | "beforeProduction"
) =>
  scenario({
    name: `customer promise: late ${delivery}`,
    story: (org) =>
      Effect.gen(function* () {
        const ask = yield* delivery === "both"
          ? globexAsked(org)
          : promised(org);
        yield* globexShipped(org);
        yield* nudge(org, ask, 5);
        yield* org.transport.settle;
        yield* say(org, "charlie", delivered, {
          in: "support",
          at:
            delivery === "beforeProduction"
              ? { day: 3, hour: 10 }
              : { day: 4, hour: 9 },
          thread: ask,
        });
        if (delivery !== "beforeProduction") {
          yield* org.transport.settle;
          yield* promiseUpdate(org, ask);
        }
        return { ask: ask.subject, exportFix };
      }),
    sees: ({ ask, exportFix }) => ({
      charlie: {
        waiting: [],
        needsYou:
          delivery === "beforeProduction"
            ? [{ root: ask, shownAs: "tell", cause: "finished live" }]
            : [],
        done: delivery === "beforeProduction" ? [] : [{ root: ask }],
      },
      dan: danAfterExportMerge(exportFix),
    }),
  });

const competingReply = (outcome: "open" | "withdrawn" | "not withdrawn") =>
  scenario({
    name: `customer promise: a late update is judged alongside a same-thread Reply (${outcome})`,
    story: (org) =>
      Effect.gen(function* () {
        const ask = yield* promised(org);
        yield* globexShipped(org);
        yield* say(
          org,
          "charlie",
          `${mention("maya")} Can you check whether the CSV export still drops rows?`,
          { in: "support", at: { day: 3, hour: 15 }, thread: ask }
        );
        const roots = { ask: ask.subject };
        if (outcome === "open") {
          return roots;
        }
        yield* org.transport.settle;
        yield* nudge(org, ask, 5);
        yield* org.transport.settle;
        yield* say(
          org,
          "charlie",
          outcome === "withdrawn"
            ? `${delivered} Never mind, Maya, I no longer need you to check.`
            : delivered,
          {
            in: "support",
            at: { day: 4, hour: 9 },
            thread: ask,
          }
        );
        return roots;
      }),
    sees: ({ ask }) =>
      outcome === "open"
        ? {
            maya: { needsYou: [{ root: ask, shownAs: "reply" }] },
            charlie: { needsYou: [{ root: ask, shownAs: "tell" }] },
          }
        : {
            maya: {
              needsYou: [],
              waiting: [],
              done: [
                {
                  root: ask,
                  cause:
                    outcome === "withdrawn"
                      ? "resolved withdrawn"
                      : "resolved answered",
                },
              ],
            },
            charlie: { needsYou: [], waiting: [], done: [{ root: ask }] },
          },
  });

export const customerPromises = [
  customerPromise("waiting"),
  customerPromise("needsYou"),
  customerPromise("done"),
  customerPromise("needsYou", false),
  lateCustomerPromise,
  lateCustomerReply("replyOnly"),
  lateCustomerReply("both"),
  competingReply("open"),
  competingReply("not withdrawn"),
  competingReply("withdrawn"),
  lateCustomerReply("beforeProduction"),
  supersededCustomerPromise("withdrawn"),
  supersededCustomerPromise("deleted"),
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
