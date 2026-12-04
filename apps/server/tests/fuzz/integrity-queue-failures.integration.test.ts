import { afterEach, describe, expect, test } from "bun:test";
import { RunSettled, type Settled } from "@avazal/agents/ports/run-settled";
import type { RunRow } from "@avazal/agents/repositories/run-rows";
import type { AmbientJob, RunReaction } from "@avazal/ambient/domain/jobs";
import { AmbientQueue } from "@avazal/ambient/ports/ambient-queue";
import { TriggerBacklogStoreLive } from "@avazal/ambient/repositories/trigger-backlog";
import { AmbientNotices } from "@avazal/ambient/services/notices/notices";
import { TriggerBacklogLive } from "@avazal/ambient/services/trigger-backlog";
import {
  type Announcement,
  IngestAnnouncements,
} from "@avazal/chat/ports/ingest-announcements";
import { MessageArrivals } from "@avazal/chat/ports/message-arrivals";
import { AppReplies } from "@avazal/chat-sync/services/surfaces/app-replies";
import { JobQueueError } from "@avazal/jobs";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import {
  ExternalId,
  toConversationId,
  toWorkspaceId,
} from "@avazal/schema/chat/ids";
import { OrganizationId, UserId } from "@avazal/schema/principal";
import { EmojiName } from "@avazal/schema/slack/ids";
import { TestDatabase } from "@avazal/testing/test-database";
import { DateTime, Effect, Exit, Layer, Schema } from "effect";
import {
  RunSettledLive,
  SettledObserversLive,
} from "../../src/agents/run-settled";
import { AppEventsGate } from "../../src/assistant/app-events";
import { ReactionGate } from "../../src/assistant/reaction-gate";
import { IngestAnnouncementsLive } from "../../src/chat/ingest-announcements";

const sent: AmbientJob[][] = [];
let failures = 0;

afterEach(() => {
  sent.length = 0;
  failures = 0;
});

const queue = Layer.succeed(AmbientQueue, {
  enqueue: (jobs) =>
    Effect.suspend(() => {
      if (failures > 0) {
        failures -= 1;
        return Effect.fail(
          new JobQueueError({ reason: "queue unavailable", cause: null })
        );
      }
      sent.push([...jobs]);
      return Effect.void;
    }),
});

const reactionJob: RunReaction = {
  _tag: "RunReaction",
  userId: UserId.make("user_queue"),
  organizationId: OrganizationId.make("org_queue"),
  ref: { source: "chat", conversationId: "chcv_queue", id: "1.000100" },
  emoji: Schema.decodeSync(EmojiName)("eyes"),
  added: true,
  at: DateTime.unsafeMake(0),
};

const arrived: string[] = [];

const announcements = IngestAnnouncementsLive.pipe(
  Layer.provide(
    Layer.mergeAll(
      queue,
      Layer.succeed(MessageArrivals, {
        arrived: (found) =>
          Effect.sync(() => {
            arrived.push(...found.map(({ messageId }) => messageId));
          }),
      }),
      Layer.mock(AppReplies, {}),
      Layer.succeed(ReactionGate, {
        jobsOf: () => Effect.succeed([reactionJob]),
      }),
      Layer.succeed(AppEventsGate, { jobsOf: () => Effect.succeed([]) })
    )
  )
);

const reacted: Announcement = {
  _tag: "Reacted",
  organizationId: "org_queue",
  workspaceId: toWorkspaceId("chws_queue"),
  conversationId: toConversationId("chcv_queue"),
  messageId: ExternalId.make("1.000100"),
  memberExternalId: ExternalId.make("U0QUEUE"),
  emoji: "eyes",
  added: true,
};

const announce = Effect.flatMap(IngestAnnouncements, (port) =>
  port.announce([reacted])
).pipe(Effect.provide(announcements));

const run: RunRow = {
  id: "arun_queue",
  organizationId: "org_queue",
  requesterUserId: "user_queue",
  connectionId: null,
  access: "key",
  triggerId: null,
  triggerCause: null,
  harness: "fake",
  executor: "connected",
  nativeInput: null,
  nativeProgress: null,
  nativeResult: null,
  model: null,
  modelFallback: null,
  title: "Check the readme",
  target: null,
  state: "done",
  externalId: null,
  externalUrl: null,
  source: { _tag: "Direct" },
  bound: false,
  reply: null,
  cursor: null,
  lastSeq: 3,
  watch: true,
  preapproved: null,
  places: null,
  reads: null,
  routes: null,
  outcome: null,
  deliveries: null,
  match: null,
  threadKey: null,
  captain: null,
  leaseOwner: null,
  leaseUntil: null,
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

const settledRun: Settled = { run, outcome: "finished", seq: 3 };

const settle = Effect.flatMap(RunSettled, (port) =>
  port.settled(settledRun)
).pipe(
  Effect.provide(
    RunSettledLive.pipe(
      Layer.provide(SettledObserversLive),
      Layer.provide(TriggerBacklogLive),
      Layer.provide(TriggerBacklogStoreLive),
      Layer.provide(
        Layer.mergeAll(queue, Layer.mock(AmbientNotices, {}), TestDatabase)
      )
    )
  )
);

describe("queue failures keep the work", () => {
  test("QF-06: a reaction verb whose enqueue fails fails the announcement, so the delivery is retried, and with a healthy queue it is enqueued once", async () => {
    await Effect.runPromise(announce);
    expect(sent).toEqual([[reactionJob]]);

    sent.length = 0;
    failures = 1;
    const exit = await Effect.runPromiseExit(announce);
    expect(Exit.isFailure(exit)).toBe(true);
    expect(sent).toEqual([]);

    await Effect.runPromise(announce);
    expect(sent).toEqual([[reactionJob]]);
  });

  test("QF-08: a settled run is tracked with a healthy queue", async () => {
    await Effect.runPromise(settle);
    expect(sent).toEqual([
      [
        {
          _tag: "TrackRun",
          organizationId: OrganizationId.make("org_queue"),
          runId: AgentRunId.make("arun_queue"),
          seq: 3,
        },
      ],
    ]);
  });

  test("QF-08: a settled run whose tracking enqueue fails once is still tracked afterwards, not dropped with a warning", async () => {
    failures = 1;
    await Effect.runPromise(settle);
    expect(sent.flat().map(({ _tag }) => _tag)).toEqual(["TrackRun"]);
  }, 30_000);
});
