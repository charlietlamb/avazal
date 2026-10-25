import { makeConnectionsMemory } from "@avazal/auth/connections";
import { ChatProviders, makeChatProviders } from "@avazal/chat/chat-provider";
import type { ChatJob } from "@avazal/chat/jobs";
import { type RateBudgets, RateBudgetsLive } from "@avazal/chat/rate-budgets";
import { CryptoMemoryKmsLive } from "@avazal/crypto/layers";
import { Database } from "@avazal/db/client";
import { account } from "@avazal/db/schema";
import { Transient } from "@avazal/google-sync/errors";
import { SlackConfig } from "@avazal/slack/config";
import { signBody } from "@avazal/slack/signature";
import { makeSlackProvider } from "@avazal/slack/slack-provider";
import { SLACK_PROVIDER_ID, SlackWireLive } from "@avazal/slack/wire";
import { makeSlackFake, SlackFake } from "@avazal/slack-fake";
import { seedOrganization } from "@avazal/testing/fixtures";
import { TestDatabase } from "@avazal/testing/test-database";
import { FetchHttpClient } from "@effect/platform";
import { Clock, Effect, Layer, Option, Redacted, Ref } from "effect";
import { ChatJobs } from "../src/services/chat-jobs";
import { ChatSync, ChatSyncLive } from "../src/services/chat-sync";
import { ChatConnectLive, ConnectChat } from "../src/services/connect-chat";

const SIGNING_SECRET = "test-signing-secret";

const jobLog = Effect.runSync(Ref.make<readonly ChatJob[]>([]));

const RecordedJobs = Layer.succeed(
  ChatJobs,
  ChatJobs.of({
    enqueue: (job) => Ref.update(jobLog, (jobs) => [...jobs, job]),
  })
);

const memory = makeConnectionsMemory();
const connections = memory.control;

const FakeLive = Layer.scoped(SlackFake, makeSlackFake());

const slackConfig = (listed: boolean) =>
  Layer.effect(
    SlackConfig,
    Effect.map(SlackFake, (fake) => ({
      apiUrl: fake.apiUrl,
      appId: Option.some("A0FAKEAPP"),
      appListed: listed,
      appToken: Option.none(),
      botToken: Option.none(),
      signingSecret: Option.some(Redacted.make(SIGNING_SECRET)),
      socketMode: false,
    }))
  );

const ProvidersLive = Layer.effect(
  ChatProviders,
  Effect.map(makeSlackProvider, (slack) => makeChatProviders([slack]))
);

export const harness = (
  listed: boolean,
  budgets: Layer.Layer<RateBudgets, never, Database> = RateBudgetsLive
) =>
  Layer.mergeAll(ChatSyncLive, ChatConnectLive).pipe(
    Layer.provideMerge(ProvidersLive),
    Layer.provideMerge(SlackWireLive),
    Layer.provideMerge(
      Layer.mergeAll(slackConfig(listed), budgets, RecordedJobs)
    ),
    Layer.provideMerge(
      Layer.mergeAll(
        CryptoMemoryKmsLive.pipe(Layer.provideMerge(TestDatabase)),
        FakeLive,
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

export const connect = (slug: string, memberId: string) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    const db = yield* Database;
    const { organizationId, userId } = yield* seedOrganization(slug);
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
