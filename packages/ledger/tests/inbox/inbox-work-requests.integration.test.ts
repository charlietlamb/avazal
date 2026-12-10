import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Clock, Effect, Layer } from "effect";
import { AskJudge } from "../../src/asks/ask-judge";
import { deriveAsks } from "../asks/ask-support";
import { judgeAll, judgeAnswers, judgeStores } from "../asks/judge-support";
import { slackPost, timestamp } from "../asks/slack-reply-support";
import { linkerServices, linkUp } from "../support/test-linker";
import {
  atNextSeq,
  createdIds,
  rows,
  seedSource,
  withStore,
  work,
} from "../support/test-store";
import {
  derive,
  link,
  message,
  pr,
  stamp,
  ticket,
  write,
} from "../work/work-support";
import {
  ask,
  askId,
  CHARLIE,
  group,
  inbox,
  inboxServices,
  join,
  MAYA,
} from "./inbox-support";

const layer = withStore(
  Layer.mergeAll(inboxServices, linkerServices, judgeStores)
);
const SLACK = "src_request_slack";
const PR = "https://github.com/acme/app/pull/1";
const LINEAR = "https://linear.app/acme/issue/ENG-1";
type ReplyPlace = "thread" | "teammate" | "channel";

const asked = (org: string, text: string, data = {}) =>
  Effect.gen(function* () {
    yield* join(org, CHARLIE);
    yield* seedSource(org, SLACK, "slack");
    const [event = ""] = createdIds(
      yield* write(
        org,
        message(1),
        "slack.message.posted",
        { teamId: "T1", mentions: ["UCHARLIE"], ...data },
        SLACK,
        { actor: MAYA, text }
      )
    );
    yield* ask(org, { id: askId(1), root: message(1), event });
    yield* linkUp(org);
    return event;
  });

it.live(layer)("cross-source Inbox requests", (test) => {
  for (const [kind, subject, citation, initial, terminal, news] of [
    ["merged", pr(1), PR, "open", "merged", "rollingOut"],
    ["closed", pr(1), PR, "open", "closed", "wontShip"],
    ["completed", ticket(1), LINEAR, "started", "completed", "rollingOut"],
    ["canceled", ticket(1), "ENG-1", "started", "canceled", "wontShip"],
  ] as const) {
    test.effect(
      `the requested work being ${kind} clears the ask and appears in its chain`,
      () =>
        Effect.gen(function* () {
          const org = `org_request_${kind}`;
          yield* stamp(org, pr(2), { state: "open" });
          yield* stamp(
            org,
            subject,
            { state: initial },
            undefined,
            subject === ticket(1) ? { url: `${LINEAR}/local-title` } : {}
          );

          yield* link(org, pr(2), subject);
          const askEvent = yield* asked(
            org,
            `<@UCHARLIE> could you close ${citation}`,
            {
              attachment: {
                text: "Metadata mentions ENG-99 and https://github.com/acme/app/pull/2",
              },
            }
          );
          yield* derive(org, 0);
          const [open] = yield* group(org, CHARLIE, "needsYou");
          expect(open?.ask).toBe(askId(1));
          expect(open?.chain).toBeDefined();
          yield* stamp(org, pr(2), { state: "merged" });
          yield* derive(org, 0);
          expect(
            (yield* group(org, CHARLIE, "needsYou")).map(({ ask }) => ask)
          ).toEqual([askId(1)]);
          const [resolution] = createdIds(
            yield* stamp(org, subject, { state: terminal })
          );
          yield* derive(org, 0);
          expect(yield* group(org, CHARLIE, "needsYou")).toEqual([]);
          const [done] = yield* group(org, CHARLIE, "done");
          expect(done?.chain?.id).toBe(open?.chain?.id);
          expect(done?.cause).toMatchObject({
            _tag: "finished",
            news,
            event: { id: resolution },
          });
          const [reply] = createdIds(
            yield* write(org, message(2), "slack.message.posted", {}, SLACK, {
              actor: CHARLIE,
              refs: [{ to: message(1), rel: "replies_to" }],
            })
          );
          expect(yield* group(org, CHARLIE, "waiting")).toEqual([]);
          expect(yield* group(org, CHARLIE, "needsYou")).toEqual([]);
          const [afterReply] = yield* group(org, CHARLIE, "done");
          expect(afterReply?.cause).toEqual(done?.cause);
          if (reply === undefined) {
            return yield* Effect.die("Expected Slack reply to be written");
          }
          yield* atNextSeq(org, (seq) => [
            sql`insert into ledger.ask_labels (org_id, event_id, question, version_hash, p, subject_ask_id, model, policy_version, seq)
              values (${org}, ${reply}, 'promisesCustomerUpdate', decode('00', 'hex'), 0.99, ${askId(1)}, 'fake', 'v1', ${seq})`,
          ]);
          expect(yield* group(org, CHARLIE, "waiting")).toEqual([]);
          expect(yield* group(org, CHARLIE, "needsYou")).toEqual([]);
          const [afterPromise] = yield* group(org, CHARLIE, "done");
          expect(afterPromise?.cause).toEqual(done?.cause);
          const view = yield* work(org, open?.chain?.id ?? "");
          expect(view.events.map(({ id }) => id)).toEqual(
            expect.arrayContaining([askEvent, resolution, reply])
          );
          if (kind === "closed") {
            yield* stamp(org, subject, { state: "reopened" });
            yield* derive(org, 0);
            expect(yield* group(org, CHARLIE, "done")).toEqual([]);
            const [reopened] = yield* group(org, CHARLIE, "needsYou");
            expect(reopened?.ask).toBe(askId(1));
            expect(reopened?.chain?.id).toBe(open?.chain?.id);
          }
        })
    );
  }

  for (const [acknowledgement, followUp, provider = "GitHub", invalidation] of [
    ["thread", "thread"],
    ["thread", "teammate"],
    ["thread", "teammate", "GitHub", "settled"],
    ["thread", "channel"],
    ["channel", "channel"],
    ["thread", "channel", "Linear"],
    ["thread", "channel", "Linear", "reopen"],
    ["thread", "channel", "Linear", "collision"],
  ] as const) {
    const title =
      invalidation === undefined
        ? `a ${followUp} Slack follow-up clears Tell after a ${acknowledgement} acknowledgement and ${provider} completion`
        : `a late Linear ${invalidation} prevents a channel reply from joining the ask`;
    test.effect(
      invalidation === "settled"
        ? "a judged teammate Tell follow-up prevents later channel chatter joining the ask"
        : title,
      () =>
        Effect.gen(function* () {
          const org = `org_request_tell_${provider.toLowerCase()}_${acknowledgement}_${followUp}_${invalidation}`;
          const linear = provider === "Linear";
          const target = linear ? ticket(1) : pr(1);
          const url = linear ? LINEAR : PR;
          const now = yield* Clock.currentTimeMillis;
          const channel = { sourceId: SLACK };
          const thread = timestamp(now, -40);
          yield* join(org, CHARLIE);
          yield* stamp(
            org,
            target,
            {
              state: linear ? "started" : "open",
              ...(linear ? { linearId: "local" } : {}),
            },
            undefined,
            {
              url,
              at: new Date(now - 50_000).toISOString(),
            }
          );
          const asked = yield* slackPost(
            org,
            {
              user: "UMAYA",
              ts: thread,
              text: `<@UCHARLIE> could you ${linear ? "complete" : "merge"} ${url}`,
            },
            channel
          );
          yield* ask(org, {
            id: askId(1),
            event: asked.id,
            root: asked.subject,
          });
          yield* linkUp(org);
          yield* derive(org, 0);

          const reply = (text: string, offset: number, where: ReplyPlace) =>
            slackPost(
              org,
              {
                user: where === "teammate" ? "UDAN" : "UCHARLIE",
                text,
                ts: timestamp(now, offset),
                ...(where === "channel" ? {} : { thread_ts: thread }),
              },
              channel
            );
          judgeAnswers(true);
          yield* reply("I’ll merge it.", -30, acknowledgement);
          yield* judgeAll(org);
          const [waiting] = yield* group(org, CHARLIE, "waiting");
          expect(waiting?.ask).toBe(askId(1));

          const stage = (state: string, offset: number, linearId = "local") =>
            stamp(
              org,
              target,
              { state, ...(linear ? { linearId } : {}) },
              undefined,
              {
                at: new Date(now + offset * 1000).toISOString(),
              }
            );
          if (linear) {
            yield* stage("completed", -28);
            yield* stage("todo", -27);
            yield* derive(org, 0);
            judgeAnswers(true);
            const stale = yield* reply("Ready for rollout.", -26, "channel");
            yield* judgeAll(org);
            yield* linkUp(org);
            yield* derive(org, 0);
            const chain = yield* work(org, target);
            expect(chain.events.map(({ id }) => id)).not.toContain(stale.id);
          }
          if (invalidation === "collision") {
            yield* stage("completed", -20, "other");
            judgeAnswers(true);
            const unrelated = yield* reply(
              "Ready for rollout.",
              -10,
              "channel"
            );
            yield* deriveAsks(org);
            yield* Effect.flatMap(AskJudge, (judge) => judge.runOnce);
            expect(
              yield* rows(sql`select 1 from ledger.edges where org_id = ${org}
              and from_ref = ${unrelated.id} and to_ref = ${asked.id} and rel = 'replies_to'`)
            ).toEqual([]);
            return;
          }
          yield* stage(linear ? "completed" : "merged", -20);
          yield* derive(org, 0);
          const [tell] = yield* group(org, CHARLIE, "needsYou");
          expect(tell).toMatchObject({ ask: askId(1), shownAs: "tell" });

          if (followUp !== "thread") {
            judgeAnswers(false);
            yield* reply("Lunch is in the kitchen.", -15, followUp);
            yield* judgeAll(org);
            expect(yield* group(org, CHARLIE, "needsYou")).toEqual([tell]);
          }

          judgeAnswers(true);
          const settlement = yield* reply(
            "Merged and ready to roll out.",
            -10,
            followUp
          );
          if (invalidation === "reopen") {
            yield* deriveAsks(org);
            yield* stage("todo", -12);
            yield* Effect.flatMap(AskJudge, (judge) => judge.runOnce);
            yield* linkUp(org);
            yield* derive(org, 0);
            const chain = yield* work(org, target);
            expect(chain.events.map(({ id }) => id)).not.toContain(
              settlement.id
            );
            return;
          }
          yield* judgeAll(org);
          yield* linkUp(org);
          yield* derive(org, 0);
          expect(yield* group(org, CHARLIE, "needsYou")).toEqual([]);
          const [done] = yield* group(org, CHARLIE, "done");
          expect(done).toMatchObject({
            ask: askId(1),
            cause: {
              _tag: "resolved",
              by: followUp === "teammate" ? "teammate" : "answered",
              event: { id: settlement.id },
            },
          });
          const chain = yield* work(org, done?.chain?.id ?? "");
          expect(chain.events.map(({ id }) => id)).toContain(settlement.id);
          if (followUp === "teammate" && invalidation === undefined) {
            yield* atNextSeq(org, (seq) => [
              sql`insert into ledger.ask_labels (org_id, event_id, question, version_hash, p, model, policy_version, seq)
                values (${org}, ${asked.id}, 'important', decode('00', 'hex'), 0.1, 'fake', 'v1', ${seq})`,
            ]);
            const cause = done?.cause;
            if (cause?._tag !== "resolved") {
              return yield* Effect.die("Expected teammate to clear Tell");
            }
            yield* inbox(org, CHARLIE, (store) =>
              store.mark({
                ask: askId(1),
                mark: "kept",
                keptSeq: cause.event.seq,
              })
            );
            expect(yield* group(org, CHARLIE, "needsYou")).toEqual([
              { ...tell, important: 0.1 },
            ]);
          }
          if (invalidation === "settled") {
            const later = yield* reply("Ready for rollout.", -5, "channel");
            yield* judgeAll(org);
            expect(
              yield* rows(sql`select 1 from ledger.edges where org_id = ${org}
              and from_ref = ${later.id} and to_ref = ${asked.id} and rel = 'replies_to'`)
            ).toEqual([]);
          }
        })
    );
  }

  for (const [kind, text] of [
    [
      "unresolved second reference",
      `<@UCHARLIE> could you close ${PR} and ZZZ-404`,
    ],
    [
      "foreign Linear workspace",
      "<@UCHARLIE> could you close https://linear.app/foreign/issue/ENG-1",
    ],
    [
      "foreign Linear workspace plus local key",
      "<@UCHARLIE> could you close ENG-1 (https://linear.app/foreign/issue/ENG-1)",
    ],
    ["malformed Linear URL", `<@UCHARLIE> could you close ${LINEAR}abc`],
    ["malformed GitHub URL", `<@UCHARLIE> could you close ${PR}xyz`],
    ["incidental", `<@UCHARLIE> here's the context: ${PR}`],
    [
      "ambiguous",
      `<@UCHARLIE> could you close ${PR} and https://github.com/acme/app/pull/2`,
    ],
  ] as const) {
    test.effect(
      `a citation that is ${kind} does not attach the ask or resolve it`,
      () =>
        Effect.gen(function* () {
          const org = `org_request_${kind.replaceAll(" ", "_")}`;
          const target = kind.includes("Linear") ? ticket(1) : pr(1);
          yield* stamp(
            org,
            target,
            { state: "open" },
            undefined,
            target === ticket(1) ? { url: LINEAR } : {}
          );
          yield* stamp(org, pr(2), { state: "open" });
          const askEvent = yield* asked(org, text);
          yield* stamp(org, target, {
            state: target === ticket(1) ? "completed" : "merged",
          });
          yield* derive(org, 0);
          const [open] = yield* group(org, CHARLIE, "needsYou");
          expect(open?.ask).toBe(askId(1));
          expect(open?.chain).toBeUndefined();
          const view = yield* work(org, target);
          expect(view.events.map(({ id }) => id)).not.toContain(askEvent);
        })
    );
  }
});
