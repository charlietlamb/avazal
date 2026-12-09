import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Clock, Effect, Layer } from "effect";
import { slackPost, timestamp } from "../asks/slack-reply-support";
import { linkerServices, linkUp } from "../support/test-linker";
import {
  atNextSeq,
  createdIds,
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
  inboxServices,
  join,
  MAYA,
} from "./inbox-support";

const layer = withStore(Layer.merge(inboxServices, linkerServices));
const SLACK = "src_request_slack";
const PR = "https://github.com/acme/app/pull/1";
const LINEAR = "https://linear.app/acme/issue/ENG-1";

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

  test.effect(
    "a Slack follow-up clears Tell after acknowledging and merging requested work",
    () =>
      Effect.gen(function* () {
        const org = "org_request_tell_after_merge";
        const now = yield* Clock.currentTimeMillis;
        const channel = { sourceId: SLACK };
        const thread = timestamp(now, -40);
        yield* join(org, CHARLIE);
        yield* stamp(org, pr(1), { state: "open" }, undefined, {
          at: new Date(now - 50_000).toISOString(),
        });
        const asked = yield* slackPost(
          org,
          {
            user: "UMAYA",
            ts: thread,
            text: `<@UCHARLIE> could you merge ${PR}`,
          },
          channel
        );
        yield* ask(org, { id: askId(1), event: asked.id, root: asked.subject });
        yield* linkUp(org);
        yield* derive(org, 0);

        const reply = (text: string, offset: number) =>
          slackPost(
            org,
            {
              user: "UCHARLIE",
              text,
              ts: timestamp(now, offset),
              thread_ts: thread,
            },
            channel
          );
        yield* reply("I’ll merge it.", -30);
        const [waiting] = yield* group(org, CHARLIE, "waiting");
        expect(waiting?.ask).toBe(askId(1));

        yield* stamp(org, pr(1), { state: "merged" }, undefined, {
          at: new Date(now - 20_000).toISOString(),
        });
        yield* derive(org, 0);
        const [tell] = yield* group(org, CHARLIE, "needsYou");
        expect(tell).toMatchObject({ ask: askId(1), shownAs: "tell" });

        yield* reply("Merged and ready to roll out.", -10);
        expect(yield* group(org, CHARLIE, "needsYou")).toEqual([]);
        const [done] = yield* group(org, CHARLIE, "done");
        expect(done?.ask).toBe(askId(1));
      })
  );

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
