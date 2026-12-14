import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Clock, Effect, Layer, TestClock, TestContext } from "effect";
import { group, inbox, inboxServices, join } from "../inbox/inbox-support";
import { linkerServices, linkUp } from "../support/test-linker";
import { slackServices } from "../support/test-slack";
import { withStore, work } from "../support/test-store";
import { derive, idOf, link, pr, stamp } from "../work/work-support";
import { deriveAsks } from "./ask-support";
import { channelPicks, DAN, jev, judgeAll, judgeStores } from "./judge-support";
import {
  ACK,
  askInSlack,
  deleteSlackPost,
  slackEdit,
  slackPost,
  timestamp,
} from "./slack-reply-support";

const layer = withStore(
  Layer.mergeAll(inboxServices, judgeStores, slackServices, linkerServices)
);
const SIX_MINUTES = 6 * 60;

const needsYou = (org: string) =>
  Effect.map(group(org, DAN, "needsYou"), (items) =>
    items.map(({ ask }) => ask)
  );

const offered = () =>
  jev
    .calls()
    .flatMap(({ state }) =>
      Array.isArray((state as { asks?: unknown }).asks)
        ? [(state as { asks: unknown[] }).asks.length]
        : []
    )
    .at(-1);

const chatter = (org: string, now: number, count: number) =>
  Effect.forEach(
    Array.from({ length: count }, (_, i) => i),
    (i) =>
      slackPost(org, {
        user: "UINES",
        text: "Unrelated channel chatter",
        ts: timestamp(now, -299 + i),
      }),
    { discard: true }
  );

const opened = (org: string) =>
  Effect.gen(function* () {
    yield* join(org, DAN);
    const now = yield* Clock.currentTimeMillis;
    const ask = yield* askInSlack(
      org,
      "UDAN",
      timestamp(now, -SIX_MINUTES - 60)
    );
    expect(yield* needsYou(org)).toEqual([ask.ask]);
    return { ask, now, ts: timestamp(now, -60) };
  });

it.live(layer)("Slack channel replies", (test) => {
  test.effect(
    "a top-level acknowledgement six minutes later resolves the ask and joins its existing chain",
    () =>
      Effect.gen(function* () {
        const org = "org_slack_channel_ack";
        const { ask, ts } = yield* opened(org);
        const pull = pr(1);
        const chain = idOf(org, pull);
        yield* stamp(org, pull, { state: "open" });
        yield* link(org, ask.subject, pull);
        const cursor = yield* derive(org, 0);
        const before = yield* work(org, pull);
        expect(before.waiting.map((row) => row.ask)).toEqual([ask.ask]);

        channelPicks("answers1");
        const reply = yield* slackPost(org, { user: "UDAN", text: ACK, ts });
        yield* judgeAll(org);
        yield* linkUp(org);
        yield* derive(org, cursor);

        expect(yield* needsYou(org)).toEqual([]);
        const { item } = yield* inbox(org, DAN, (store) =>
          store.get(ask.ask)
        ).pipe(Effect.orDie);
        expect(item).toMatchObject({ stage: "done", chain: { id: chain } });

        const after = yield* work(org, pull);
        expect(String(after.item.id)).toBe(chain);
        expect(after.waiting).toEqual([]);
        const eventIds = after.events.map(({ id }) => id);
        expect(eventIds).toContain(ask.id);
        expect(eventIds).toContain(reply.id);
      })
  );

  for (const [name, text, choice, place, open] of [
    ["an answer", ACK, "answers1", {}, false],
    ["an unrelated post", "Lunch is in the kitchen.", "none", {}, true],
    ["an answer in another channel", ACK, "answers1", { channel: "C2" }, true],
  ] as const) {
    test.effect(
      `${name} 77 minutes later ${open ? "leaves the ask open" : "resolves the ask"}`,
      () =>
        Effect.gen(function* () {
          const org = `org_slack_channel_late_${name.replaceAll(" ", "_")}`;
          yield* join(org, DAN);
          const now = yield* Clock.currentTimeMillis;
          const ask = yield* askInSlack(org, "UDAN", timestamp(now, -80 * 60));
          channelPicks(choice);
          yield* slackPost(
            org,
            { user: "UDAN", text, ts: timestamp(now, -3 * 60) },
            place
          );
          yield* judgeAll(org);
          expect(yield* needsYou(org)).toEqual(open ? [ask.ask] : []);
        })
    );
  }

  for (const mentioned of ["UMAYA", "UDAN"]) {
    test.effect(
      `a top-level answer that mentions ${mentioned} is offered to the judge and resolves the ask`,
      () =>
        Effect.gen(function* () {
          const org = `org_slack_channel_mention_${mentioned}`;
          yield* join(org, DAN);
          const now = yield* Clock.currentTimeMillis;
          const ask = yield* askInSlack(
            org,
            "UDAN",
            timestamp(now, -4 * 86_400)
          );
          expect(yield* needsYou(org)).toEqual([ask.ask]);
          channelPicks("answers1");
          yield* slackPost(org, {
            user: "UDAN",
            text: `<@${mentioned}> ${ACK}`,
            ts: timestamp(now, -60),
          });
          yield* judgeAll(org);
          expect(offered()).toBe(1);
          expect(yield* needsYou(org)).toEqual([]);
        })
    );
  }

  test.effect(
    "an ask stays in the Inbox and can be answered 40 days later",
    () =>
      Effect.gen(function* () {
        const org = "org_slack_channel_forty_days";
        yield* TestClock.setTime(Date.now());
        yield* join(org, DAN);
        const now = yield* Clock.currentTimeMillis;
        const ask = yield* askInSlack(org, "UDAN", timestamp(now, -60));
        yield* TestClock.adjust("40 days");
        expect(yield* needsYou(org)).toEqual([ask.ask]);
        channelPicks("answers1");
        yield* slackPost(org, {
          user: "UDAN",
          text: ACK,
          ts: timestamp(yield* Clock.currentTimeMillis, -60),
        });
        yield* judgeAll(org);
        expect(offered()).toBe(1);
        expect(yield* needsYou(org)).toEqual([]);
      }).pipe(Effect.provide(TestContext.TestContext))
  );

  test.effect(
    "an older open ask does not make a late answer to the latest ask ambiguous",
    () =>
      Effect.gen(function* () {
        const org = "org_slack_channel_late_older";
        yield* join(org, DAN);
        const now = yield* Clock.currentTimeMillis;
        const older = yield* askInSlack(org, "UDAN", timestamp(now, -180 * 60));
        yield* askInSlack(org, "UDAN", timestamp(now, -80 * 60));
        channelPicks("answers1");
        yield* slackPost(org, {
          user: "UDAN",
          text: ACK,
          ts: timestamp(now, -3 * 60),
        });
        yield* judgeAll(org);
        expect(yield* needsYou(org)).toEqual([older.ask]);
      })
  );

  test.effect(
    "a late answer reaches an older ask once a newer ask in the channel is answered",
    () =>
      Effect.gen(function* () {
        const org = "org_slack_channel_late_after_answered";
        yield* join(org, DAN);
        const now = yield* Clock.currentTimeMillis;
        const older = yield* askInSlack(org, "UDAN", timestamp(now, -230 * 60));
        const newer = yield* askInSlack(org, "UDAN", timestamp(now, -120 * 60));
        channelPicks("answers1");
        yield* slackPost(org, {
          user: "UDAN",
          text: ACK,
          ts: timestamp(now, -119 * 60),
        });
        yield* judgeAll(org);
        expect(yield* needsYou(org)).toEqual([older.ask]);
        yield* slackPost(org, {
          user: "UDAN",
          text: ACK,
          ts: timestamp(now, -3 * 60),
        });
        yield* judgeAll(org);
        expect(offered()).toBe(1);
        expect(yield* needsYou(org)).toEqual([]);
        const { item } = yield* inbox(org, DAN, (store) =>
          store.get(newer.ask)
        ).pipe(Effect.orDie);
        expect(item.stage).toBe("done");
      })
  );

  for (const [name, user, text, choice, place] of [
    ["another channel", "UDAN", ACK, "answers1", { channel: "C2" }],
    [
      "another Slack source",
      "UDAN",
      ACK,
      "answers1",
      { sourceId: "src_other_slack" },
    ],
    ["another channel member", "UINES", ACK, "answers1", {}],
    ["unrelated content", "UDAN", "Lunch is in the kitchen.", "none", {}],
  ] as const) {
    test.effect(`${name} leaves the ask open`, () =>
      Effect.gen(function* () {
        const org = `org_slack_channel_${name.replaceAll(" ", "_")}`;
        const { ask, ts } = yield* opened(org);
        channelPicks(choice);
        yield* slackPost(org, { user, text, ts }, place);
        yield* judgeAll(org);
        expect(yield* needsYou(org)).toEqual([ask.ask]);
      })
    );
  }

  test.effect("with two open asks the judge can pick the older one", () =>
    Effect.gen(function* () {
      const org = "org_slack_channel_two_asks";
      const { ask, now, ts } = yield* opened(org);
      const other = yield* askInSlack(org, "UDAN", timestamp(now, -300));
      channelPicks("answers2");
      yield* slackPost(org, { user: "UDAN", text: ACK, ts });
      yield* judgeAll(org);
      expect(yield* needsYou(org)).toEqual([other.ask]);
      const { item } = yield* inbox(org, DAN, (store) =>
        store.get(ask.ask)
      ).pipe(Effect.orDie);
      expect(item.stage).toBe("done");
    })
  );

  test.effect("a reply the judge cannot place leaves both asks open", () =>
    Effect.gen(function* () {
      const org = "org_slack_channel_unplaced";
      const { ask, now, ts } = yield* opened(org);
      const other = yield* askInSlack(org, "UDAN", timestamp(now, -300));
      yield* chatter(org, now, 49);
      channelPicks("none");
      yield* slackPost(org, { user: "UDAN", text: ACK, ts });
      yield* judgeAll(org);
      expect(offered()).toBe(2);
      expect(yield* needsYou(org)).toEqual([other.ask, ask.ask]);
    })
  );

  test.effect(
    "an answered ask does not make a later acknowledgement ambiguous",
    () =>
      Effect.gen(function* () {
        const org = "org_slack_channel_sequential";
        const { ask: first, now } = yield* opened(org);
        channelPicks("answers1");
        yield* slackPost(org, {
          user: "UDAN",
          text: ACK,
          ts: timestamp(now, -300),
        });
        yield* judgeAll(org);
        expect(yield* needsYou(org)).toEqual([]);
        const second = yield* askInSlack(org, "UDAN", timestamp(now, -240));
        expect(yield* needsYou(org)).toEqual([second.ask]);
        channelPicks("answers1");
        yield* slackPost(org, {
          user: "UDAN",
          text: ACK,
          ts: timestamp(now, -180),
        });
        yield* judgeAll(org);
        expect(yield* needsYou(org)).toEqual([]);
        for (const ask of [first, second]) {
          const { item } = yield* inbox(org, DAN, (store) =>
            store.get(ask.ask)
          ).pipe(Effect.orDie);
          expect(item.stage).toBe("done");
        }
      })
  );

  for (const before of [true, false]) {
    test.effect(
      `a native thread answer ${before ? "before" : "after"} the channel post takes that ask out of the choice`,
      () =>
        Effect.gen(function* () {
          const org = `org_slack_channel_native_${before}`;
          const { ask: first, now, ts } = yield* opened(org);
          yield* askInSlack(org, "UDAN", timestamp(now, -240));
          channelPicks("answers1");
          yield* slackPost(org, {
            user: "UDAN",
            text: ACK,
            thread_ts: timestamp(now, -SIX_MINUTES - 60),
            ts: timestamp(now, before ? -180 : -30),
          });
          yield* slackPost(org, { user: "UDAN", text: ACK, ts });
          yield* judgeAll(org);
          expect(offered()).toBe(1);
          expect(yield* needsYou(org)).toEqual([]);
          const { item } = yield* inbox(org, DAN, (store) =>
            store.get(first.ask)
          ).pipe(Effect.orDie);
          expect(item.stage).toBe("done");
        })
    );
  }

  test.effect(
    "a single ask is still eligible after more than 50 unrelated posts",
    () =>
      Effect.gen(function* () {
        const org = "org_slack_channel_busy";
        const { ask, now, ts } = yield* opened(org);
        yield* chatter(org, now, 51);
        channelPicks("answers1");
        yield* slackPost(org, { user: "UDAN", text: ACK, ts });
        yield* judgeAll(org);
        expect(yield* needsYou(org)).toEqual([]);
        const { item } = yield* inbox(org, DAN, (store) =>
          store.get(ask.ask)
        ).pipe(Effect.orDie);
        expect(item.stage).toBe("done");
      })
  );

  test.effect("a quick unrelated channel post is only a link hint", () =>
    Effect.gen(function* () {
      const org = "org_slack_channel_quick_unrelated";
      const { ask, now } = yield* opened(org);
      const pull = pr(1);
      yield* stamp(org, pull, { state: "open" });
      yield* link(org, ask.subject, pull);
      channelPicks("none");
      const reply = yield* slackPost(org, {
        user: "UDAN",
        text: "Lunch is in the kitchen.",
        ts: timestamp(now, -SIX_MINUTES - 30),
      });
      yield* linkUp(org);
      yield* judgeAll(org);
      yield* derive(org, 0);

      expect(yield* needsYou(org)).toEqual([ask.ask]);
      const chain = yield* work(org, pull);
      expect(chain.events.map(({ id }) => id)).not.toContain(reply.id);
    })
  );

  test.effect("editing away the acknowledgement removes the resolution", () =>
    Effect.gen(function* () {
      const org = "org_slack_channel_ack_edited";
      const { ask, now, ts } = yield* opened(org);
      const message = { user: "UDAN", text: ACK, ts };
      channelPicks("answers1");
      const pull = pr(1);
      yield* stamp(org, pull, { state: "open" });
      yield* link(org, ask.subject, pull);
      yield* derive(org, 0);
      const reply = yield* slackPost(org, message);
      yield* judgeAll(org);
      expect(yield* needsYou(org)).toEqual([]);
      expect((yield* work(org, pull)).events.map(({ id }) => id)).toContain(
        reply.id
      );

      channelPicks("none");
      yield* slackEdit(
        org,
        message,
        "Lunch is in the kitchen.",
        timestamp(now, -59)
      );
      yield* judgeAll(org);
      expect(yield* needsYou(org)).toEqual([ask.ask]);
      expect((yield* work(org, pull)).events.map(({ id }) => id)).not.toContain(
        reply.id
      );
    })
  );

  for (const settled of [false, true]) {
    test.effect(
      settled
        ? "deleting the acknowledgement removes the resolution"
        : "an acknowledgement deleted before settlement cannot resolve the ask",
      () =>
        Effect.gen(function* () {
          const org = `org_slack_channel_ack_deleted_${settled}`;
          const { ask, ts } = yield* opened(org);
          const message = { user: "UDAN", text: ACK, ts };
          channelPicks("answers1");
          yield* slackPost(org, message);
          if (settled) {
            yield* judgeAll(org);
            expect(yield* needsYou(org)).toEqual([]);
          } else {
            yield* deriveAsks(org);
          }

          yield* deleteSlackPost(org, message);
          yield* judgeAll(org);
          expect(yield* needsYou(org)).toEqual([ask.ask]);
        })
    );
  }
});
