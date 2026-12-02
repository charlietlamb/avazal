import { expect } from "bun:test";
import { NativeRun } from "@avazal/agents/ports/native-run";
import { RunStore } from "@avazal/agents/repositories/run-store";
import { SlackNative } from "@avazal/ambient/ports/slack-native";
import { NativeSlackRunnerLive } from "@avazal/ambient/services/native/native-runner";
import { Triggers } from "@avazal/ambient/services/triggers";
import { ChatBotGrants } from "@avazal/chat/repositories/accounts/chat-bot-grants";
import { ChatPreferencesStoreLive } from "@avazal/chat/repositories/chat-preferences";
import { ChatSync } from "@avazal/chat-sync/services/chat-sync";
import { ChatTokensLive } from "@avazal/chat-sync/services/connections/chat-tokens";
import { ChatIngest } from "@avazal/chat-sync/services/ingest/ingest";
import { Database } from "@avazal/db/client";
import { agentRun, chatAccount } from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { NativeProgress } from "@avazal/schema/ambient/triggers/native-slack";
import { SlackMemberId, toAccountId } from "@avazal/schema/chat/ids";
import { eq } from "drizzle-orm";
import { Context, Duration, Effect, Layer, Option, Schema } from "effect";
import { makeNativeSlackProvider } from "../../src/agents/native-slack-provider";
import { makeNativeSlackInboxRecovery } from "../../src/chat/native-slack-inbox-recovery";
import { NativeSlackInboxStoreLive } from "../../src/repositories/native-slack-inbox-store";
import { UnusedPushVerifier } from "../api-client";
import { linkSlackConnect } from "../assistant/assistant-harness";
import {
  openWorkspace,
  servicesHarness,
  TEST_OUTBOX_CONFIG,
} from "../worker/worker-harness";
import { connectSlack, SLACK } from "./chat-write-harness";

export const sendHarness = (
  slack: Layer.Layer<SlackFake>,
  allowed: ReadonlySet<string>
) =>
  NativeSlackInboxStoreLive.pipe(
    Layer.provideMerge(
      servicesHarness({ enabled: false }, TEST_OUTBOX_CONFIG, allowed, slack)
    ),
    Layer.provideMerge(UnusedPushVerifier)
  );

export const prepareSend = Effect.fn("SlackSendTest.prepare")(function* (
  slug: string,
  allowed: Set<string>
) {
  const fake = yield* SlackFake;
  yield* fake.setAutoEvents(false);
  const linked = yield* connectSlack(slug);
  const owner = Option.getOrThrow(yield* openWorkspace(`${slug}@acme.test`));
  yield* linkSlackConnect(linked.session);
  const bots = yield* ChatBotGrants;
  const grant = Option.getOrThrow(yield* bots.forWorkspace(linked.workspaceId));
  const sync = yield* ChatSync;
  yield* sync.handle({
    _tag: "ChatBotInspect",
    authAccountId: grant.authAccountId,
  });
  expect(
    Option.getOrThrow(yield* bots.forWorkspace(linked.workspaceId)).botUserId
  ).toBe("U0AVAZALBOT");
  allowed.add(owner.organizationId);
  const db = yield* Database;
  const [account] = yield* Effect.promise(() =>
    db
      .select()
      .from(chatAccount)
      .where(eq(chatAccount.workspaceId, linked.workspaceId))
  );
  const conversationId = linked.conversationOf(SLACK.general);
  const rule = yield* (yield* Triggers).create(owner, {
    name: slug,
    scope: "personal",
    when: {
      _tag: "Message",
      conditions: [
        { fieldId: "where", op: { _tag: "Is", values: [conversationId] } },
      ],
    },
    routes: [{ _tag: "Me" }],
    agent: {
      _tag: "Avazal",
      slack: {
        destination: {
          workspaceId: linked.workspaceId,
          accountId: toAccountId(account?.id),
          memberId: SlackMemberId.make(linked.memberId),
        },
        recipe: "summarize",
      },
    },
    prompt: "Summarize the incident.",
  });
  const text = "Checkout stopped accepting orders after the release.";
  const posted = yield* fake.post({
    channel: SLACK.general,
    user: SLACK.bob,
    text,
  });
  const ingest = yield* ChatIngest;
  const replay = ingest.receive(
    "slack",
    { headers: {}, rawBody: JSON.stringify(posted.envelope) },
    { trusted: true }
  );
  const scan = yield* makeNativeSlackInboxRecovery;
  expect(yield* replay).toMatchObject({ enqueued: 1 });
  yield* scan;
  const rows = Effect.promise(() =>
    db.select().from(agentRun).where(eq(agentRun.triggerId, rule.id))
  );
  const [row] = yield* rows;
  const runId = Schema.decodeUnknownSync(AgentRunId)(row?.id);
  const runs = yield* RunStore;
  const provider = yield* makeNativeSlackProvider.pipe(
    Effect.provide(Layer.merge(ChatTokensLive, ChatPreferencesStoreLive))
  );
  const modelCalls: string[] = [];
  const model = SlackNative.of({
    ...provider,
    enabledFor: (organizationId) => allowed.has(organizationId),
    modelAvailable: () => true,
    decide: (_owner, _input, evidence) =>
      Effect.sync(() => {
        modelCalls.push(runId);
        return {
          _tag: "SlackResult",
          text,
          resolvedModel: "fixture-model",
          sources: evidence.map(({ source }) => source),
        };
      }),
  });
  const build = (database: typeof db = db) =>
    Layer.build(
      NativeSlackRunnerLive.pipe(
        Layer.provide(
          Layer.merge(
            Layer.succeed(SlackNative, model),
            Layer.succeed(Database, database)
          )
        )
      )
    ).pipe(Effect.map(Context.get(NativeRun)));
  const claim = (worker: string) =>
    runs
      .claim(worker, 20, Duration.seconds(60))
      .pipe(Effect.map((claimed) => claimed.find(({ id }) => id === runId)));
  const step = Effect.fn("SlackSendTest.step")(function* (
    runner: typeof NativeRun.Service,
    worker: string
  ) {
    const acquired = yield* claim(worker);
    if (acquired === undefined) {
      return yield* Effect.dieMessage("Expected native run claim");
    }
    const next = yield* runner.step(acquired, worker);
    if (next !== "wait") {
      yield* runs.release(runId, worker, next === "continue");
    }
    return next;
  });
  const posts = Effect.map(fake.requests(), (requests) =>
    requests.filter(({ method }) => method === "chat.postMessage")
  );
  return {
    build,
    claim,
    db,
    fake,
    linked,
    modelCalls,
    owner,
    posts,
    progress: Effect.map(rows, ([row]) =>
      Schema.decodeUnknownSync(NativeProgress)(row?.nativeProgress)
    ),
    sentDm: Effect.flatMap(posts, ([post]) =>
      fake.conversation(String(post?.params.channel))
    ),
    release: (worker: string) => runs.release(runId, worker, true),
    replay,
    rows,
    runId,
    scan,
    step,
    text,
  };
});
