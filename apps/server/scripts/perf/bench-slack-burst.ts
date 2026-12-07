import { ChatAccountsLive } from "@avazal/chat/repositories/accounts/chat-accounts";
import { ChatStoreLive } from "@avazal/chat/repositories/chat-store";
import { signBody } from "@avazal/crypto/webhooks/slack-v0";
import { Database } from "@avazal/db/client";
import { chatDelivery, chatMessage } from "@avazal/db/schema";
import { queueBacklog, TestQueue } from "@avazal/testing/aws/test-queue";
import { eventually } from "@avazal/testing/eventually";
import { percentile } from "@avazal/testing/percentile";
import { and, eq, inArray, like } from "drizzle-orm";
import { Effect, Layer, Logger, Random } from "effect";
import { makeServedFetch } from "../../src/app";
import { PerfTracerLive } from "../../src/dev/perf-tracer";
import { AdmissionLive } from "../../src/http/admission";
import { MemoryGateLive } from "../../src/http/memory-gate";
import { MailWorkerLive } from "../../src/worker/worker-live";
import { apiWithoutWorker } from "../../tests/api-client";
import { connectSlack, SLACK } from "../../tests/chat/chat-write-harness";
import {
  API_ORIGIN,
  TEST_APP_ID,
  TEST_SLACK_SIGNING_SECRET,
} from "../../tests/worker/worker-harness";
import { monitor, setting } from "./chat-load-fixture";

const SCALE = {
  events: setting("EVENTS", 500),
  retries: setting("RETRIES", 250),
  windowMs: setting("WINDOW_SECONDS", 300) * 1000,
  seed: setting("SEED", 20_261_130),
};
const MINUTE_SHARES = [0.4, 0.18, 0.05, 0.22, 0.15];
const BURST_SHARE = 0.7;
const BURST_SPAN = 0.1;
const SLACK_ACK_MS = 3000;
const SLACK_RETRY_DELAYS_MS = [1000, 60_000, 300_000];
const SCHEDULED_RETRY_AFTER_MS = 3000;
const HEALTH_EVERY_MS = 1000;
const MESSAGE_TS_BASE = 1_792_950_000;
const DRAIN_TIMEOUT_MS = 600_000;
const COUNTED = [
  "chat delivery duplicate dropped",
  "chat delivery not applied live, queued",
  "chat apply slow",
] as const;

const BenchHarness = Layer.mergeAll(
  ChatAccountsLive,
  ChatStoreLive,
  MailWorkerLive,
  AdmissionLive,
  MemoryGateLive
).pipe(Layer.provideMerge(apiWithoutWorker()));

const counts = new Map<string, number>(COUNTED.map((message) => [message, 0]));
const CountingLogger = Logger.make(({ message }) => {
  const text = Array.isArray(message) ? message.join(" ") : String(message);
  const seen = counts.get(text);
  if (seen !== undefined) {
    counts.set(text, seen + 1);
  }
});

const random = (seed: number) => {
  const seeded = Random.make(seed);
  return () => Effect.runSync(seeded.next);
};

const arrivalAt = (next: () => number) => {
  const minuteMs = SCALE.windowMs / MINUTE_SHARES.length;
  let pick = next();
  const minute = MINUTE_SHARES.findIndex((share) => {
    pick -= share;
    return pick < 0;
  });
  const within = next() < BURST_SHARE ? next() * BURST_SPAN : next();
  return (Math.max(minute, 0) + within) * minuteMs;
};

const eventOf = (
  index: number,
  next: () => number,
  memberId: string,
  messageTs: readonly string[]
) => {
  const eventTs = `${1_792_940_000 + index}.000200`;
  const kind = next();
  if (kind < 0.35) {
    const id = index % 2 === 0 ? SLACK.alice : SLACK.bob;
    return {
      type: "user_change",
      event_ts: eventTs,
      user: {
        id,
        team_id: SLACK.team,
        name: id.toLowerCase(),
        real_name: `Burst ${id}`,
        profile: {
          real_name: `Burst ${id}`,
          display_name: `burst-${id.toLowerCase()}`,
          title: `Title revision ${index}`,
          status_text: `status ${index}`,
        },
      },
    };
  }
  if (kind < 0.7) {
    return {
      type: "member_joined_channel",
      user: memberId,
      channel: index % 2 === 0 ? SLACK.general : SLACK.secret,
      channel_type: "C",
      team: SLACK.team,
      event_ts: eventTs,
    };
  }
  if (kind < 0.9 || messageTs.length === 0) {
    const ts = `${MESSAGE_TS_BASE + index}.000100`;
    return {
      type: "message",
      channel: SLACK.general,
      user: SLACK.bob,
      ts,
      event_ts: ts,
      text: `burst message ${index}`,
    };
  }
  return {
    type: "reaction_added",
    user: SLACK.bob,
    reaction: "eyes",
    item: {
      type: "message",
      channel: SLACK.general,
      ts: messageTs[Math.floor(next() * messageTs.length)],
    },
    event_ts: eventTs,
  };
};

interface Send {
  readonly at: number;
  readonly body: string;
  readonly retryNum: number;
  readonly retryReason?: string;
}

const schedule = (memberId: string) => {
  const next = random(SCALE.seed);
  const messageTs: string[] = [];
  const sends: Send[] = [];
  for (let index = 0; index < SCALE.events; index += 1) {
    const event = eventOf(index, next, memberId, messageTs);
    if (event.type === "message") {
      messageTs.push(event.event_ts);
    }
    const body = JSON.stringify({
      type: "event_callback",
      team_id: SLACK.team,
      api_app_id: TEST_APP_ID,
      event_id: `Ev0BURST${index}`,
      event_time: 1_792_940_000 + index,
      authorizations: [{ user_id: memberId, is_bot: false }],
      event,
    });
    const at = arrivalAt(next);
    sends.push({ at, body, retryNum: 0 });
    if (index < SCALE.retries) {
      sends.push({
        at: at + SCHEDULED_RETRY_AFTER_MS,
        body,
        retryNum: 1,
        retryReason: "http_timeout",
      });
    }
  }
  return { sends: sends.toSorted((a, b) => a.at - b.at), messageTs };
};

const signed = ({ body, retryNum, retryReason }: Send) => {
  const timestamp = String(Math.floor(Date.now() / 1000));
  return new Request(`${API_ORIGIN}/webhooks/slack/events`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-slack-request-timestamp": timestamp,
      "x-slack-signature": signBody(TEST_SLACK_SIGNING_SECRET, timestamp, body),
      ...(retryNum === 0
        ? {}
        : {
            "x-slack-retry-num": String(retryNum),
            "x-slack-retry-reason": retryReason ?? "http_error",
          }),
    },
    body,
  });
};

const rowsLike = (workspaceId: string, messageTs: readonly string[]) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(async () => {
      const [claims, messages] = await Promise.all([
        db
          .select({ id: chatDelivery.deliveryId })
          .from(chatDelivery)
          .where(like(chatDelivery.deliveryId, `${workspaceId}:Ev0BURST%`)),
        db
          .select({ id: chatMessage.externalId })
          .from(chatMessage)
          .where(
            and(
              eq(chatMessage.workspaceId, workspaceId),
              inArray(chatMessage.externalId, [...messageTs])
            )
          ),
      ]);
      return { claims: claims.length, messages: messages.length };
    })
  );

const bench = Effect.gen(function* () {
  const { workspaceId, memberId } = yield* connectSlack("slack-burst");
  const { fetch } = yield* makeServedFetch;
  const queue = yield* TestQueue;
  const { sends, messageTs } = schedule(memberId);
  const acks: { status: number; ms: number; retryNum: number }[] = [];
  const pending: Promise<void>[] = [];
  const started = performance.now();
  const stop = monitor(fetch, HEALTH_EVERY_MS);

  const send = async (attempt: Send): Promise<void> => {
    await Bun.sleep(Math.max(0, started + attempt.at - performance.now()));
    const sentAt = performance.now();
    const response = await fetch(signed(attempt));
    await response.arrayBuffer();
    const ms = performance.now() - sentAt;
    acks.push({ status: response.status, ms, retryNum: attempt.retryNum });
    const delay = SLACK_RETRY_DELAYS_MS[attempt.retryNum];
    if ((response.ok && ms <= SLACK_ACK_MS) || delay === undefined) {
      return;
    }
    const retry = send({
      ...attempt,
      at: performance.now() - started + delay,
      retryNum: attempt.retryNum + 1,
      retryReason: response.ok ? "http_timeout" : "http_error",
    });
    pending.push(retry);
    await retry;
  };

  yield* Effect.promise(() => Promise.all(sends.map(send)));
  yield* Effect.promise(() => Promise.all(pending));
  const lastAckMs = performance.now() - started;
  yield* eventually(
    queueBacklog(queue),
    (backlog) => backlog === 0,
    DRAIN_TIMEOUT_MS
  );
  const drainedMs = performance.now() - started;
  const load = yield* Effect.promise(stop);
  const ackMs = acks.map(({ ms }) => ms);
  const rows = yield* rowsLike(workspaceId, messageTs);
  return {
    scale: SCALE,
    requests: acks.length,
    adaptiveRetries: acks.length - sends.length,
    ok: acks.filter(({ status }) => status === 200).length,
    busy503: acks.filter(({ status }) => status === 503).length,
    otherStatus: acks.filter(({ status }) => status !== 200 && status !== 503)
      .length,
    slowerThanSlackTimeout: ackMs.filter((ms) => ms > SLACK_ACK_MS).length,
    ackP50Ms: Math.round(percentile(ackMs, 0.5)),
    ackP95Ms: Math.round(percentile(ackMs, 0.95)),
    ackMaxMs: Math.round(percentile(ackMs, 1)),
    ...load,
    cpuBudgetPercent: Math.round(load.maxCpuPercent / setting("VCPU", 0.5)),
    claimedEvents: rows.claims,
    messagesLanded: rows.messages,
    messagesExpected: messageTs.length,
    duplicatesDropped: counts.get(COUNTED[0]),
    liveTimeoutsQueued: counts.get(COUNTED[1]),
    slowApplies: counts.get(COUNTED[2]),
    lastAckSeconds: Math.round(lastAckMs / 1000),
    drainedSeconds: Math.round(drainedMs / 1000),
  };
}).pipe(
  Effect.scoped,
  Effect.provide(BenchHarness),
  Effect.provide(Logger.add(CountingLogger)),
  Effect.provide(PerfTracerLive)
);

console.log(`RESULT ${JSON.stringify(await Effect.runPromise(bench))}`);
process.exit(0);
