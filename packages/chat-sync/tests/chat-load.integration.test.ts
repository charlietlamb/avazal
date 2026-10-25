import { expect } from "bun:test";
import { ChatDirectoryLive } from "@avazal/chat/chat-directory";
import { ChatLookupsLive } from "@avazal/chat/chat-lookups";
import { RateBudgets, RateBudgetsLive } from "@avazal/chat/rate-budgets";
import { SLACK_PROVIDER_ID } from "@avazal/slack/wire";
import { SlackFake } from "@avazal/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/slack-fake/default-workspace";
import { it } from "@avazal/testing/effect-test";
import { Clock, Config, Console, Duration, Effect, Layer } from "effect";
import { ChatIngest } from "../src/services/ingest";
import { connect, harness, queuedJobs, signed } from "./harness";
import {
  plaintextRows,
  reactionsIn,
  sampled,
  searcher,
  storedIn,
  timesStored,
  workspaceOf,
} from "./load-queries";
import {
  addChannel,
  BURST_CYCLE,
  type BurstCycle,
  burstCycle,
  drainTimed,
  percentile,
  perSecond,
  seedHistory,
  wordOf,
} from "./load-scenarios";

const { alice } = DEFAULT_WORKSPACE;
const BURST_CHANNEL = "C0BURST";
const BACKFILL_CHANNEL = "C0BACKFILL";
const TIMEOUT = 900_000;
const SEARCH_SAMPLE = 10;

const burstSize = Config.integer("CHAT_LOAD_BURST").pipe(
  Config.withDefault(50)
);
const backfillSize = Config.integer("CHAT_LOAD_BACKFILL").pipe(
  Config.withDefault(1000)
);

const UnpacedBudgets = Layer.succeed(
  RateBudgets,
  RateBudgets.of({
    reserve: () => Effect.succeed(Duration.zero),
    penalize: () => Effect.void,
  })
);

const MODES = [
  { pacing: "slack budgets", budgets: RateBudgetsLive },
  { pacing: "unpaced", budgets: UnpacedBudgets },
] as const;

const connected = (slug: string) =>
  Effect.gen(function* () {
    const linked = yield* connect(slug, alice);
    const drained = yield* drainTimed;
    const workspaceId = yield* workspaceOf(linked.organizationId);
    return { linked, workspaceId, drained };
  });

const burst = (pacing: string) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    const ingest = yield* ChatIngest;
    const deliveries = yield* burstSize;
    yield* fake.setAutoEvents(false);
    yield* addChannel(BURST_CHANNEL, "burst");
    const { linked, workspaceId } = yield* connected("chatload_burst");
    const cycles: readonly BurstCycle[] = yield* Effect.forEach(
      Array.from(
        { length: Math.floor(deliveries / BURST_CYCLE) },
        (_, cycle) => cycle
      ),
      (cycle) => burstCycle(BURST_CHANNEL, cycle)
    );
    const envelopes = cycles.flatMap((cycle) => cycle.envelopes);

    const receivedAt = new Map<string, number>();
    const started = yield* Clock.currentTimeMillis;
    for (const envelope of envelopes) {
      const at = yield* Clock.currentTimeMillis;
      const received = yield* ingest.receive(
        SLACK_PROVIDER_ID,
        signed(envelope, at),
        { trusted: false }
      );
      expect(received.enqueued).toBe(1);
      receivedAt.set(envelope.event_id, at);
    }
    const drained = yield* drainTimed;
    const totalMillis = (yield* Clock.currentTimeMillis) - started;
    const latencies = [...receivedAt].map(
      ([deliveryId, at]) => (drained.ingestedAt.get(deliveryId) ?? at) - at
    );
    yield* Console.log(
      JSON.stringify({
        scenario: "burst",
        pacing,
        deliveries: envelopes.length,
        totalSeconds: totalMillis / 1000,
        deliveriesPerSecond: perSecond(envelopes.length, totalMillis),
        receiveToStoredP50Ms: percentile(latencies, 0.5),
        receiveToStoredP95Ms: percentile(latencies, 0.95),
        handleP50Ms: percentile(drained.handleMillis, 0.5),
        handleP95Ms: percentile(drained.handleMillis, 0.95),
        jobs: Object.fromEntries(drained.ran),
      })
    );

    const topLevel = cycles.flatMap((cycle) => [
      cycle.root,
      cycle.edited.ts,
      cycle.linked,
      cycle.removed,
      cycle.plain.ts,
    ]);
    const replies = cycles.flatMap((cycle) => cycle.replies);
    const expected = [...topLevel, ...replies];
    const counts = yield* timesStored(workspaceId, expected);
    const rows = yield* storedIn(workspaceId, BURST_CHANNEL);
    const byId = new Map(rows.map((row) => [row.externalId, row]));
    const removed = new Set(cycles.map((cycle) => cycle.removed));
    const edited = new Set(cycles.map((cycle) => cycle.edited.ts));
    const roots = new Set(cycles.map((cycle) => cycle.root));
    const search = yield* searcher(linked, workspaceId);
    const sample = sampled(
      cycles.map((cycle, index) => ({ cycle, index })),
      SEARCH_SAMPLE
    );
    const slotWord = (index: number, slot: number) =>
      wordOf("m", index * BURST_CYCLE + slot);

    expect({
      ingested: drained.ingestedAt.size,
      stored: rows.length,
      storedOnce: expected.every((id) => counts.get(id) === 1),
      deleted: rows.filter((row) => row.deletedAt !== null).length,
      deletedAreRemovals: rows.every(
        (row) => (row.deletedAt !== null) === removed.has(row.externalId)
      ),
      editedAreEdits: rows.every(
        (row) => (row.editedAt !== null) === edited.has(row.externalId)
      ),
      rootReplyCounts: [...roots].map((root) => byId.get(root)?.replyCount),
      repliesThreaded: replies.every((reply) =>
        roots.has(byId.get(reply)?.threadRootId ?? "")
      ),
      reactions: (yield* reactionsIn(workspaceId)).filter(
        (reaction) => roots.has(reaction.messageId) && reaction.emoji === "eyes"
      ).length,
      queued: (yield* queuedJobs).length,
      plaintextRows: yield* plaintextRows,
      plainHits: yield* Effect.forEach(sample, ({ cycle }) =>
        search.ids(cycle.plain.word)
      ),
      editHits: yield* Effect.forEach(sample, ({ cycle }) =>
        search.ids(cycle.edited.word)
      ),
      preEditHits: (yield* Effect.forEach(sample, ({ index }) =>
        search.ids(slotWord(index, 1))
      )).flat(),
      removedHits: (yield* Effect.forEach(sample, ({ index }) =>
        search.ids(slotWord(index, 4))
      )).flat(),
      links: (yield* search.page("", "link")).counts.messages,
    }).toEqual({
      ingested: envelopes.length,
      stored: expected.length,
      storedOnce: true,
      deleted: cycles.length,
      deletedAreRemovals: true,
      editedAreEdits: true,
      rootReplyCounts: cycles.map(() => 2),
      repliesThreaded: true,
      reactions: cycles.length,
      queued: 0,
      plaintextRows: 0,
      plainHits: sample.map(({ cycle }) => [cycle.plain.ts]),
      editHits: sample.map(({ cycle }) => [cycle.edited.ts]),
      preEditHits: [],
      removedHits: [],
      links: cycles.length,
    });
  });

const backfill = (pacing: string) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    const size = yield* backfillSize;
    yield* fake.setAutoEvents(false);
    yield* addChannel(BACKFILL_CHANNEL, "backfill");
    const posted = yield* seedHistory(BACKFILL_CHANNEL, size);

    const started = yield* Clock.currentTimeMillis;
    const { linked, workspaceId, drained } =
      yield* connected("chatload_backfill");
    const totalMillis = (yield* Clock.currentTimeMillis) - started;
    const pages = (yield* fake.requests()).filter(
      (request) =>
        request.method === "conversations.history" &&
        request.params.channel === BACKFILL_CHANNEL
    ).length;
    yield* Console.log(
      JSON.stringify({
        scenario: "backfill",
        pacing,
        messages: size,
        totalSeconds: totalMillis / 1000,
        messagesPerSecond: perSecond(size, totalMillis),
        pages,
        handleP50Ms: percentile(drained.handleMillis, 0.5),
        handleP95Ms: percentile(drained.handleMillis, 0.95),
        jobs: Object.fromEntries(drained.ran),
      })
    );

    const rows = yield* storedIn(workspaceId, BACKFILL_CHANNEL);
    const stored = new Set(rows.map((row) => row.externalId));
    const search = yield* searcher(linked, workspaceId);
    const sample = sampled(
      posted.map((ts, index) => ({ ts, word: wordOf("h", index) })),
      SEARCH_SAMPLE
    );
    expect({
      stored: rows.length,
      distinct: stored.size,
      oldest: stored.has(posted[0] ?? ""),
      newest: stored.has(posted.at(-1) ?? ""),
      missing: posted.filter((ts) => !stored.has(ts)).length,
      queued: (yield* queuedJobs).length,
      plaintextRows: yield* plaintextRows,
      hits: yield* Effect.forEach(sample, (item) => search.ids(item.word)),
    }).toEqual({
      stored: size,
      distinct: size,
      oldest: true,
      newest: true,
      missing: 0,
      queued: 0,
      plaintextRows: 0,
      hits: sample.map((item) => [item.ts]),
    });
  });

const loadLayer = (budgets: (typeof MODES)[number]["budgets"]) =>
  Layer.mergeAll(ChatDirectoryLive, ChatLookupsLive).pipe(
    Layer.provideMerge(harness(true, {}, budgets))
  );

for (const { pacing, budgets } of MODES) {
  it.live(loadLayer(budgets), TIMEOUT)(`sealed chat burst, ${pacing}`, (it) => {
    it.effect(
      "a burst of mixed webhook deliveries lands each message once, sealed and searchable",
      () => burst(pacing)
    );
  });

  it.live(loadLayer(budgets), TIMEOUT)(
    `sealed chat backfill, ${pacing}`,
    (it) => {
      it.effect(
        "a long channel history backfills every message once, sealed and searchable",
        () => backfill(pacing)
      );
    }
  );
}
