import { expect } from "bun:test";
import { Listener } from "@avazal/db-client/listener";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Clock, Deferred, Effect, Layer, Schedule } from "effect";
import { MapJob } from "../../src/intake/map-job";
import { DELIVERY_CHANNEL } from "../../src/intake/store/delivery-repository";
import { TAIL_CHANNEL } from "../../src/store/watermark";
import { FireDispatch } from "../../src/triggers/fire-dispatch";
import { SemanticTriggerOff } from "../../src/triggers/semantic-trigger";
import { FireDispatchLive } from "../../src/triggers/store/fire-dispatch-live";
import { FIRES_CHANNEL } from "../../src/triggers/store/fires-repository";
import { TriggerMatcher } from "../../src/triggers/trigger-matcher";
import { postAsBot } from "../support/slack-fake";
import {
  chooseChannel,
  deliver,
  fake,
  installWorkspace,
  message,
  slackChannel,
  slackTs,
  uniqueId,
} from "../support/test-slack";
import { rows } from "../support/test-store";
import { arm, mentioning, OWNER_USER, senderLayer, triggerLayer } from "./trigger-support";

const layer = FireDispatchLive.pipe(
  Layer.provide(Layer.merge(senderLayer, SemanticTriggerOff)),
  Layer.provideMerge(triggerLayer)
);

const fixture = Effect.gen(function* () {
  const org = uniqueId("org_slack_workers_");
  const teamId = uniqueId("T");
  const slackUserId = uniqueId("U");
  const bot = uniqueId("UBOT");
  yield* installWorkspace(org, { teamId, bot });
  const workspace = yield* installWorkspace(org, {
    teamId,
    userId: OWNER_USER,
    slackUserId,
  });
  const source = uniqueId("C");
  const broadcast = uniqueId("C");
  slackChannel(broadcast, { members: [bot] });
  yield* chooseChannel(workspace, source, { name: "shipped" });
  const now = yield* Clock.currentTimeMillis;
  const armAt = (n: number, note: object = {}) =>
    arm(org, {
      n,
      since: new Date(Number(slackTs(now, 0)) * 1000 - 1000).toISOString(),
      note: {
        name: "DM me on shipped",
        prompt: "Notify me whenever an update comes in on shipped.",
        ...note,
        when: {
          sources: [{
            _tag: "Message",
            events: { _tag: "Any" },
            conditions: [{ fieldId: "where", op: { _tag: "Is", values: [source] } }],
          }],
        },
      },
    });
  const send = (index: number, text: string, extra: object = {}, id = uniqueId("Ev")) =>
    deliver(workspace, message(source, slackTs(now, index), text, extra), {
      id,
      nowMillis: now,
    });
  return { armAt, broadcast, now, org, send, slackUserId, source, teamId };
});

const workers = Effect.gen(function* () {
  yield* Effect.forkScoped((yield* MapJob).run);
  yield* Effect.forkScoped((yield* TriggerMatcher).run);
  yield* Effect.forkScoped((yield* FireDispatch).run);
});

const observe = (org: string) =>
  Effect.gen(function* () {
    const stages: Record<string, number> = {};
    const listener = yield* Listener;
    yield* listener.listen({
      channels: [DELIVERY_CHANNEL, TAIL_CHANNEL, FIRES_CHANNEL],
      onNotification: (channel, payload) => {
        if (payload === org) {
          stages[channel] = performance.now();
        }
      },
      onReconnect: Effect.void,
    });
    return stages;
  });

const waitFor = <A, E, R>(read: Effect.Effect<A, E, R>, until: (value: A) => boolean) =>
  read.pipe(Effect.repeat({ until, schedule: Schedule.spaced("5 millis") }), Effect.timeout("5 seconds"));

const deliveredTo = (channel: string) =>
  fake.calls.filter(({ method, params }) => method === "chat.postMessage" && params.get("channel") === channel);

const fireRows = (org: string) =>
  rows<{ cause: string; destination: string; outcome: string | null }>(
    sql`select cause, destination, outcome from ledger.fires where org_id = ${org} order by created_at, id`
  );

it.live(layer)("autonomous Slack trigger workers", (test) => {
  test.effect("times a signed cold post and a warm reply", () =>
    Effect.scoped(Effect.gen(function* () {
      const { armAt, org, send, now, slackUserId } = yield* fixture;
      yield* armAt(1);
      const stages = yield* observe(org);
      const author = uniqueId("U");
      const previous = fake.handlers.get("users.info");
      fake.handlers.set("users.info", ({ params }) =>
        params.get("user") === author
          ? Effect.as(Effect.sleep("250 millis"), { body: { ok: true, user: { profile: { display_name: "Taylor" } } } })
          : { body: { ok: false, error: "user_not_found" } }
      );
      yield* Effect.addFinalizer(() => Effect.sync(() => {
        if (previous === undefined) fake.handlers.delete("users.info");
        else fake.handlers.set("users.info", previous);
      }));
      yield* workers;
      for (const index of [2, 3]) {
        const start = performance.now();
        const startEpoch = yield* Clock.currentTimeMillis;
        const response = yield* send(index, "Deploy completed", {
          user: author,
          ...(index === 2 ? {} : { thread_ts: slackTs(now, 1) }),
        });
        const ack = performance.now();
        expect(response).toEqual({ _tag: "ack", outcome: "accepted" });
        yield* waitFor(fireRows(org), (fires) => fires.filter((fire) => fire.outcome === "sent").length === index - 1);
        expect(deliveredTo(slackUserId)).toHaveLength(index - 1);
        console.log("slack stages", index, (deliveredTo(slackUserId).at(-1)?.at ?? 0) - startEpoch, Object.fromEntries(Object.entries({ ack, ...stages }).map(([key, at]) => [key, Math.round(at - start)])));
      }
    }))
  );

  test.effect("times an owner DM while a previous broadcast is in flight", () =>
    Effect.scoped(Effect.gen(function* () {
      const { armAt, broadcast, send, slackUserId } = yield* fixture;
      yield* armAt(1, mentioning([{id: broadcast, name: "broadcast"}]));
      yield* armAt(2);
      const entered = yield* Deferred.make<void>();
      const previous = fake.handlers.get("chat.postMessage");
      fake.handlers.set("chat.postMessage", (call) =>
        call.params.get("channel") === broadcast
          ? Deferred.succeed(entered, undefined).pipe(Effect.zipRight(Effect.sleep("800 millis")), Effect.as(postAsBot(call)))
          : postAsBot(call)
      );
      yield* Effect.addFinalizer(() => Effect.sync(() => {
        if (previous === undefined) fake.handlers.delete("chat.postMessage");
        else fake.handlers.set("chat.postMessage", previous);
      }));
      yield* workers;
      yield* send(1, "First");
      yield* Deferred.await(entered).pipe(Effect.timeout("5 seconds"));
      const start = yield* Clock.currentTimeMillis;
      yield* send(2, "Second");
      const dms = yield* waitFor(Effect.sync(() => deliveredTo(slackUserId)), (calls) => calls.length === 2);
      console.log("slack competing send ms", (dms[1]?.at ?? 0) - start);
    }))
  );
});
