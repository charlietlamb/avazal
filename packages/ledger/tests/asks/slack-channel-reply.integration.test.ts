import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Clock, Effect, Layer } from "effect";
import { group, inbox, inboxServices, join } from "../inbox/inbox-support";
import { linkerServices, linkUp } from "../support/test-linker";
import { slackServices } from "../support/test-slack";
import { withStore, work } from "../support/test-store";
import { derive, idOf, link, pr, stamp } from "../work/work-support";
import { deriveAsks } from "./ask-support";
import { answerWith, DAN, judgeAll, judgeStores } from "./judge-support";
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

        answerWith({ answers: 0.95 });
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

  for (const [name, text, score, place, open] of [
    ["an answer", ACK, 0.95, {}, false],
    ["an unrelated post", "Lunch is in the kitchen.", 0.05, {}, true],
    ["an answer in another channel", ACK, 0.95, { channel: "C2" }, true],
  ] as const) {
    test.effect(
      `${name} 77 minutes later ${open ? "leaves the ask open" : "resolves the ask"}`,
      () =>
        Effect.gen(function* () {
          const org = `org_slack_channel_late_${name.replaceAll(" ", "_")}`;
          yield* join(org, DAN);
          const now = yield* Clock.currentTimeMillis;
          const ask = yield* askInSlack(org, "UDAN", timestamp(now, -80 * 60));
          answerWith({ answers: score });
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

  test.effect(
    "a late answer reaches an older ask once a newer ask in the channel is answered",
    () =>
      Effect.gen(function* () {
        const org = "org_slack_channel_late_shadowed";
        yield* join(org, DAN);
        const now = yield* Clock.currentTimeMillis;
        const stripe = yield* askInSlack(org, "UDAN", timestamp(now, -230 * 60));
        yield* askInSlack(org, "UDAN", timestamp(now, -120 * 60));
        answerWith({ answers: 0.95 });
        yield* slackPost(org, {
          user: "UDAN",
          text: ACK,
          ts: timestamp(now, -119 * 60),
        });
        yield* judgeAll(org);
        expect(yield* needsYou(org)).toEqual([stripe.ask]);
        answerWith({ answers: 0.95 });
        yield* slackPost(org, {
          user: "UDAN",
          text: ACK,
          ts: timestamp(now, -3 * 60),
        });
        yield* judgeAll(org);
        expect(yield* needsYou(org)).toEqual([]);
      })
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
        answerWith({ answers: 0.95 });
        yield* slackPost(org, {
          user: "UDAN",
          text: ACK,
          ts: timestamp(now, -3 * 60),
        });
        yield* judgeAll(org);
        expect(yield* needsYou(org)).toEqual([older.ask]);
      })
  );

  for (const [name, user, text, score, place] of [
    ["another channel", "UDAN", ACK, 0.95, { channel: "C2" }],
    [
      "another Slack source",
      "UDAN",
      ACK,
      0.95,
      { sourceId: "src_other_slack" },
    ],
    ["another channel member", "UINES", ACK, 0.95, {}],
    ["unrelated content", "UDAN", "Lunch is in the kitchen.", 0.05, {}],
  ] as const) {
    test.effect(`${name} leaves the ask open`, () =>
      Effect.gen(function* () {
        const org = `org_slack_channel_${name.replaceAll(" ", "_")}`;
        const { ask, ts } = yield* opened(org);
        answerWith({ answers: score });
        yield* slackPost(org, { user, text, ts }, place);
        yield* judgeAll(org);
        expect(yield* needsYou(org)).toEqual([ask.ask]);
      })
    );
  }

  test.effect(
    "two recent asks to the same person leave a channel reply ambiguous",
    () =>
      Effect.gen(function* () {
        const org = "org_slack_channel_ambiguous";
        const { ask, now, ts } = yield* opened(org);
        const other = yield* askInSlack(org, "UDAN", timestamp(now, -300));
        answerWith({ answers: 0.95 });
        yield* slackPost(org, { user: "UDAN", text: ACK, ts });
        yield* judgeAll(org);
        expect(yield* needsYou(org)).toEqual([other.ask, ask.ask]);
      })
  );

  test.effect(
    "channel chatter cannot hide an eligible ask and make an acknowledgement look unambiguous",
    () =>
      Effect.gen(function* () {
        const org = "org_slack_channel_truncated";
        const { ask, now, ts } = yield* opened(org);
        const other = yield* askInSlack(org, "UDAN", timestamp(now, -300));
        yield* chatter(org, now, 49);
        expect(yield* needsYou(org)).toEqual([other.ask, ask.ask]);

        answerWith({ answers: 0.95 });
        yield* slackPost(org, { user: "UDAN", text: ACK, ts });
        yield* judgeAll(org);
        expect(yield* needsYou(org)).toEqual([other.ask, ask.ask]);
      })
  );

  test.effect(
    "an answered ask does not make a later acknowledgement ambiguous",
    () =>
      Effect.gen(function* () {
        const org = "org_slack_channel_sequential";
        const { ask: first, now } = yield* opened(org);
        answerWith({ answers: 0.95 });
        yield* slackPost(org, {
          user: "UDAN",
          text: ACK,
          ts: timestamp(now, -300),
        });
        yield* judgeAll(org);
        expect(yield* needsYou(org)).toEqual([]);
        const second = yield* askInSlack(org, "UDAN", timestamp(now, -240));
        expect(yield* needsYou(org)).toEqual([second.ask]);
        answerWith({ answers: 0.95 });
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
      before
        ? "an earlier native thread answer removes ambiguity"
        : "a later native thread answer does not retroactively remove ambiguity",
      () =>
        Effect.gen(function* () {
          const org = `org_slack_channel_native_${before}`;
          const { ask: first, now, ts } = yield* opened(org);
          const second = yield* askInSlack(org, "UDAN", timestamp(now, -240));
          answerWith({ answers: 0.95 });
          yield* slackPost(org, {
            user: "UDAN",
            text: ACK,
            thread_ts: timestamp(now, -SIX_MINUTES - 60),
            ts: timestamp(now, before ? -180 : -30),
          });
          yield* slackPost(org, { user: "UDAN", text: ACK, ts });
          yield* judgeAll(org);
          expect(yield* needsYou(org)).toEqual(before ? [] : [second.ask]);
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
        answerWith({ answers: 0.95 });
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
      answerWith({ answers: 0.05 });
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
      answerWith({ answers: 0.95 });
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

      answerWith({ answers: 0.05 });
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
          answerWith({ answers: 0.95 });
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
