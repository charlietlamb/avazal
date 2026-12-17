import { makeConnectionsMemory } from "@avazal/auth/connections/connections";
import { type ChatJob, chatGroupOf } from "@avazal/chat/domain/jobs";
import {
  ChatProviders,
  makeChatProviders,
} from "@avazal/chat/ports/chat-provider";
import {
  type Announcement,
  IngestAnnouncements,
} from "@avazal/chat/ports/ingest-announcements";
import {
  type RateBudgets,
  RateBudgetsLive,
} from "@avazal/chat/repositories/rate-budgets";
import { signBody } from "@avazal/crypto/webhooks/slack-v0";
import { Database } from "@avazal/db/client";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto";
import { account, chatWorkspace } from "@avazal/db/schema";
import { seedOrganization } from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import {
  makeSlackFake,
  SlackFake,
  type SlackFakeOptions,
} from "@avazal/fakes/slack/slack-fake";
import { Transient } from "@avazal/schema/providers/errors";
import { SlackConfig } from "@avazal/slack/config";
import { makeSlackProvider } from "@avazal/slack/provider/slack-provider";
import { SLACK_PROVIDER_ID, SlackWireLive } from "@avazal/slack/transport/wire";
import { FetchHttpClient } from "@effect/platform";
import { eq } from "drizzle-orm";
import { Clock, Duration, Effect, Layer, Option, Redacted, Ref } from "effect";
import { ChatJobs, type ChatJobsShape } from "../src/services/chat-jobs";
import { ChatSync, ChatSyncLive } from "../src/services/chat-sync";
import {
  ChatConnectLive,
  ConnectChat,
} from "../src/services/connections/connect-chat";

const SIGNING_SECRET = "test-signing-secret";

const jobLog = Effect.runSync(Ref.make<readonly ChatJob[]>([]));

const enqueueBroken = Effect.runSync(Ref.make(false));

export const breakEnqueue = (broken: boolean) => Ref.set(enqueueBroken, broken);

const recordJobs = (beforeEnqueue: ChatJobsShape["enqueue"]) =>
  Layer.succeed(
    ChatJobs,
    ChatJobs.of({
      enqueue: (job) =>
        Effect.zipRight(beforeEnqueue(job), Ref.get(enqueueBroken)).pipe(
          Effect.flatMap((broken) =>
            broken
              ? Effect.fail(new Transient({ reason: "queue unavailable" }))
              : Ref.update(jobLog, (jobs) => [...jobs, job])
          )
        ),
    })
  );

const announcementLog = Effect.runSync(Ref.make<readonly Announcement[]>([]));

const RecordedAnnouncements = Layer.succeed(
  IngestAnnouncements,
  IngestAnnouncements.of({
    announce: (announcements) =>
      Ref.update(announcementLog, (seen) => [...seen, ...announcements]),
  })
);

const takeAnnouncements = Ref.getAndSet(announcementLog, []);

export const takeArrivals = Effect.map(takeAnnouncements, (announcements) =>
  announcements.flatMap((announcement) =>
    announcement._tag === "Arrived"
      ? [
          {
            conversationId: announcement.conversationId,
            messageId: announcement.message.id,
            organizationId: announcement.organizationId,
          },
        ]
      : []
  )
);

const memory = makeConnectionsMemory();
const connections = memory.control;

const fakeLayer = (options: SlackFakeOptions) =>
  Layer.scoped(SlackFake, makeSlackFake(options));

const slackConfig = (listed: boolean) =>
  Layer.effect(
    SlackConfig,
    Effect.map(SlackFake, (fake) => ({
      apiUrl: fake.apiUrl,
      appId: Option.some("A0FAKEAPP"),
      appListed: listed,
      canvasRichWrites: true,
      appToken: Option.none(),
      signingSecret: Option.some(Redacted.make(SIGNING_SECRET)),
      socketMode: false,
    }))
  );

const ProvidersLive = Layer.effect(
  ChatProviders,
  Effect.map(makeSlackProvider, (slack) => makeChatProviders([slack]))
);

export const harness = <S = never>(
  listed: boolean,
  fake: SlackFakeOptions = {},
  budgets: Layer.Layer<RateBudgets, never, Database> = RateBudgetsLive,
  surfaces = Layer.empty as Layer.Layer<S>,
  beforeEnqueue: ChatJobsShape["enqueue"] = () => Effect.void
) =>
  Layer.mergeAll(ChatSyncLive, ChatConnectLive).pipe(
    Layer.provideMerge(surfaces),
    Layer.provideMerge(ProvidersLive),
    Layer.provideMerge(SlackWireLive),
    Layer.provideMerge(
      Layer.mergeAll(
        slackConfig(listed),
        budgets,
        recordJobs(beforeEnqueue),
        RecordedAnnouncements
      )
    ),
    Layer.provideMerge(
      Layer.mergeAll(
        WorkspaceCryptoMemoryKmsLive.pipe(Layer.provideMerge(TestDatabase)),
        fakeLayer(fake),
        FetchHttpClient.layer,
        memory.layer
      )
    )
  );

export const takeJobs = Ref.getAndSet(jobLog, []);

export const queuedJobs = Ref.get(jobLog);

export const drainJobs = (limit = 200) =>
  Effect.gen(function* () {
    const sync = yield* ChatSync;
    const ran: string[] = [];
    while (ran.length < limit) {
      const jobs = yield* takeJobs;
      if (jobs.length === 0) {
        return ran;
      }
      for (const job of jobs) {
        ran.push(job._tag);
        yield* sync.handle(job);
      }
    }
    return yield* new Transient({ reason: "job limit reached" });
  });

interface QueuedGroup {
  readonly jobs: ChatJob[];
  readyAt: number;
}

export const runQueue = <R = never>(
  done: Effect.Effect<boolean, unknown, R>,
  deadline: Duration.Duration,
  ignored: (groupId: string) => boolean = () => false
) =>
  Effect.gen(function* () {
    const sync = yield* ChatSync;
    const groups = new Map<string, QueuedGroup>();
    const started = yield* Clock.currentTimeMillis;
    const enqueueTaken = Effect.map(takeJobs, (jobs) => {
      for (const job of jobs) {
        const group = groups.get(chatGroupOf(job)) ?? { jobs: [], readyAt: 0 };
        group.jobs.push(job);
        groups.set(chatGroupOf(job), group);
      }
    });
    const runHead = (group: QueuedGroup) =>
      Effect.gen(function* () {
        const [job] = group.jobs;
        if (job === undefined) {
          return;
        }
        const outcome = yield* Effect.either(sync.handle(job));
        const now = yield* Clock.currentTimeMillis;
        if (outcome._tag === "Left" && outcome.left._tag === "RateLimited") {
          group.readyAt = now + Duration.toMillis(outcome.left.retryAfter);
          return;
        }
        if (outcome._tag === "Left") {
          yield* Effect.logWarning("queued job failed").pipe(
            Effect.annotateLogs({ job: job._tag, error: outcome.left._tag })
          );
        }
        group.jobs.shift();
      });
    while (true) {
      yield* enqueueTaken;
      const now = yield* Clock.currentTimeMillis;
      const drained = [...groups].every(
        ([groupId, group]) => ignored(groupId) || group.jobs.length === 0
      );
      if (drained || (yield* done)) {
        return Duration.millis(now - started);
      }
      if (now - started > Duration.toMillis(deadline)) {
        return yield* new Transient({ reason: "queue deadline passed" });
      }
      const ready = [...groups.values()].filter(
        (group) => group.jobs.length > 0 && group.readyAt <= now
      );
      if (ready.length === 0) {
        yield* Effect.sleep(Duration.millis(250));
      }
      yield* Effect.forEach(ready, runHead, {
        concurrency: "unbounded",
        discard: true,
      });
    }
  });

export const connect = (
  slug: string,
  memberId: string,
  into?: { readonly organizationId: string }
) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    const db = yield* Database;
    const seeded = yield* seedOrganization(slug);
    const organizationId = into?.organizationId ?? seeded.organizationId;
    const { userId } = seeded;
    const providerAccountId = `${fake.team.id}:${memberId}`;
    const authAccountId = `acct_${slug}`;
    const now = new Date(yield* Clock.currentTimeMillis);
    yield* Effect.promise(() =>
      db.insert(account).values({
        id: authAccountId,
        accountId: providerAccountId,
        providerId: SLACK_PROVIDER_ID,
        userId,
        createdAt: now,
        updatedAt: now,
      })
    );
    connections.grant(providerAccountId, yield* fake.grantToken(memberId));
    const accountId = yield* (yield* ConnectChat).onLinked(
      {
        id: authAccountId,
        accountId: providerAccountId,
        providerId: SLACK_PROVIDER_ID,
        userId,
      },
      Effect.succeed(organizationId)
    );
    yield* Effect.promise(() =>
      db
        .update(chatWorkspace)
        .set({ importMode: "all" })
        .where(eq(chatWorkspace.organizationId, organizationId))
    );
    return { organizationId, userId, accountId, authAccountId };
  });

export const signed = (envelope: unknown, at: number, retry?: number) => {
  const rawBody = JSON.stringify(envelope);
  const timestamp = String(Math.floor(at / 1000));
  return {
    rawBody,
    headers: {
      "x-slack-request-timestamp": timestamp,
      "x-slack-signature": signBody(SIGNING_SECRET, timestamp, rawBody),
      ...(retry === undefined ? {} : { "x-slack-retry-num": String(retry) }),
    },
  };
};
