import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect, Layer } from "effect";
import { LinkModelLive } from "../../src/links/model/link-model-live";
import type { MessageCore } from "../../src/sources/slack/events/slack-events";
import { postOf } from "../../src/sources/slack/mapping/message-mapping";
import { WorkDeriverLive } from "../../src/work/store/work-deriver-live";
import { join } from "../inbox/inbox-support";
import { append, seedSource, withStore, work } from "../support/test-store";
import { derive, link, pr, stamp } from "../work/work-support";
import { asksOf } from "./ask-support";
import {
  answerWith,
  channelPicks,
  DAN,
  jev,
  judgeAll,
  judgeStores,
} from "./judge-support";

const ASK = "<@UDAN> do we have a DPA doc somewhere?";
const FOUND = "oh wait I've got it I think lol";
const NOW = Math.floor(Date.now() / 1000) - 3600;
const ts = (offset: number) => `${NOW + offset}.000000`;

const post = (
  org: string,
  message: MessageCore,
  channel = "C1",
  sourceId = "src_slack"
) =>
  Effect.gen(function* () {
    yield* seedSource(org, sourceId, "slack");
    const { event, target, refTier } = postOf(
      { id: channel, name: "team", topic: "", teamId: "T1" },
      message
    );
    yield* append(org, {
      sourceId,
      mode: "live",
      items: [{ event, target, refTier, basis: "writer" }],
    });
    return event.subject;
  });

const offeredTo = () =>
  jev.calls().flatMap(({ questions, state }) => {
    const { message, asks } = state as {
      readonly asks: readonly { readonly text: string }[];
      readonly message: string;
    };
    return "channelAnswer" in questions
      ? [{ message, asks: asks.map(({ text }) => text) }]
      : [];
  });

const layer = withStore(
  Layer.merge(judgeStores, WorkDeriverLive.pipe(Layer.provide(LinkModelLive)))
);

const open = (org: string) =>
  Effect.gen(function* () {
    yield* join(org, DAN);
    answerWith({ asksAction: 0.92, requestsWork: 0.1 });
    const subject = yield* post(org, { user: "UMAYA", text: ASK, ts: ts(0) });
    yield* judgeAll(org);
    yield* stamp(org, pr(1), { state: "open" });
    yield* link(org, subject, pr(1));
    yield* derive(org, 0);
    const [ask] = yield* asksOf(org);
    expect(
      (yield* work(org, pr(1))).waiting.map((row) => String(row.ask))
    ).toEqual([ask?.id]);
    return ask?.id;
  });

it.live(layer)("Slack asker follow-ups in Chain Waiting", (test) => {
  test.effect(
    "a top-level self-resolution next to the ask leaves Waiting",
    () =>
      Effect.gen(function* () {
        const org = "org_slack_withdrawal";
        yield* open(org);
        channelPicks("withdraws1");
        yield* post(org, { user: "UMAYA", text: FOUND, ts: ts(10) });
        yield* judgeAll(org);
        expect((yield* work(org, pr(1))).waiting).toEqual([]);
        expect(offeredTo()).toEqual([{ message: FOUND, asks: [ASK] }]);
      })
  );

  test.effect("an ambiguous continuation is judged but stays in Waiting", () =>
    Effect.gen(function* () {
      const org = "org_slack_withdrawal_ambiguous";
      const ask = yield* open(org);
      const message = "I think it might be in the docs";
      channelPicks("continues");
      yield* post(org, { user: "UMAYA", text: message, ts: ts(10) });
      yield* judgeAll(org);
      expect(offeredTo()).toEqual([{ message, asks: [ASK] }]);
      expect(
        (yield* work(org, pr(1))).waiting.map((row) => String(row.ask))
      ).toEqual([ask]);
    })
  );

  test.effect("a post to someone else is judged and Jev keeps the ask", () =>
    Effect.gen(function* () {
      const org = "org_slack_withdrawal_other_target";
      const ask = yield* open(org);
      const message = `<@UINES> ${FOUND}`;
      channelPicks("none");
      yield* post(org, { user: "UMAYA", text: message, ts: ts(10) });
      yield* judgeAll(org);
      expect(offeredTo()).toEqual([{ message, asks: [ASK] }]);
      expect(
        (yield* work(org, pr(1))).waiting.map((row) => String(row.ask))
      ).toEqual([ask]);
    })
  );

  for (const [name, user, text, offset, channel, sourceId] of [
    ["other_channel", "UMAYA", FOUND, 10, "C2"],
    ["other_source", "UMAYA", FOUND, 10, "C1", "src_other_slack"],
    ["other_author", "UDAN", FOUND, 10, "C1"],
    ["out_of_order", "UMAYA", FOUND, -1, "C1"],
  ] as const) {
    test.effect(`${name} cannot withdraw the ask`, () =>
      Effect.gen(function* () {
        const org = `org_slack_withdrawal_${name}`;
        const ask = yield* open(org);
        channelPicks("withdraws1");
        yield* post(org, { user, text, ts: ts(offset) }, channel, sourceId);
        yield* judgeAll(org);
        expect(offeredTo()).toEqual(
          name === "other_author" ? [{ message: text, asks: [ASK] }] : []
        );
        expect(
          (yield* work(org, pr(1))).waiting.map((row) => String(row.ask))
        ).toEqual([ask]);
      })
    );
  }

  test.effect(
    "a withdrawal after other channel posts and minutes later is still judged",
    () =>
      Effect.gen(function* () {
        const org = "org_slack_withdrawal_late";
        yield* open(org);
        answerWith({});
        yield* post(org, { user: "UINES", text: "Morning!", ts: ts(5) });
        channelPicks("withdraws1");
        yield* post(org, { user: "UMAYA", text: FOUND, ts: ts(600) });
        yield* judgeAll(org);
        expect(offeredTo()).toEqual([{ message: FOUND, asks: [ASK] }]);
        expect((yield* work(org, pr(1))).waiting).toEqual([]);
      })
  );

  test.effect(
    "the addressee's ordinary thread reply still clears Waiting",
    () =>
      Effect.gen(function* () {
        const org = "org_slack_withdrawal_answered";
        yield* open(org);
        answerWith({});
        yield* post(org, {
          user: "UDAN",
          text: "It's in the legal folder.",
          thread_ts: ts(0),
          ts: ts(10),
        });
        yield* judgeAll(org);
        expect((yield* work(org, pr(1))).waiting).toEqual([]);
      })
  );
});
