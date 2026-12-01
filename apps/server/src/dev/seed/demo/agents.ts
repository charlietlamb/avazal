import {
  Connections,
  ConnectionsLive,
} from "@avazal/agents/repositories/connections";
import { RunStore, RunStoreLive } from "@avazal/agents/repositories/run-store";
import { HarnessesLive } from "@avazal/agents/services/harnesses";
import { RunWakeLive } from "@avazal/agents/services/run-wake";
import {
  AgentIdentities,
  AgentIdentitiesLive,
} from "@avazal/auth/repositories/agent-identities";
import { Database } from "@avazal/db/client";
import { apikey, chatConversation, chatMessage } from "@avazal/db/schema";
import { REPOSITORY } from "@avazal/fixtures/story";
import { scopesToPermissions } from "@avazal/schema/agents/agent-scopes";
import type { IdentityDraft } from "@avazal/schema/agents/identity";
import {
  type AgentConnectionId,
  AgentRunId,
} from "@avazal/schema/agents/runs/ids";
import type { RunSource } from "@avazal/schema/agents/runs/run";
import { toConversationId, toExternalId } from "@avazal/schema/chat/ids";
import { makeBrandedId, randomCrockford } from "@avazal/schema/ids/make-id";
import type { Member } from "@avazal/schema/principal";
import { FetchHttpClient } from "@effect/platform";
import { and, desc, eq } from "drizzle-orm";
import { ConfigProvider, Effect, Layer } from "effect";
import { RUN_SCRIPTS, type RunScript } from "./agent-runs";
import { asOf, type DemoContext, minutesAgo, ownerMember } from "./context";

export const AgentsSeedLive = Layer.mergeAll(
  AgentIdentitiesLive,
  ConnectionsLive,
  RunStoreLive.pipe(Layer.provide(RunWakeLive))
).pipe(
  Layer.provide(
    HarnessesLive.pipe(
      Layer.provide(
        Layer.setConfigProvider(
          ConfigProvider.fromJson({ AGENTS_SCRIPTED_HARNESS: true })
        )
      )
    )
  ),
  Layer.provide(FetchHttpClient.layer)
);

const SCRIPTED_KEY = "fake_e2e_key_1234";
const ENGINEERING_CHANNEL = "C0ENG";

const connectScripted = (context: DemoContext, principal: Member) =>
  Effect.flatMap(Connections, (connections) =>
    connections.connect(principal, {
      _tag: "PasteKey",
      key: SCRIPTED_KEY,
      shared: false,
    })
  ).pipe(
    Effect.orDie,
    Effect.map((credential) => credential.id),
    asOf(minutesAgo(context, 60 * 24 * 6))
  );

const engineeringThread = (context: DemoContext) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const [found] = yield* Effect.promise(() =>
      db
        .select({
          conversationId: chatConversation.id,
          threadRootId: chatMessage.externalId,
        })
        .from(chatConversation)
        .innerJoin(
          chatMessage,
          eq(chatMessage.conversationId, chatConversation.id)
        )
        .where(
          and(
            eq(chatConversation.workspaceId, context.chatWorkspaceId),
            eq(chatConversation.externalId, ENGINEERING_CHANNEL)
          )
        )
        .orderBy(desc(chatMessage.sentAt))
        .limit(1)
    );
    return found;
  });

const seedRun = (
  context: DemoContext,
  connectionId: AgentConnectionId,
  thread: Effect.Effect.Success<ReturnType<typeof engineeringThread>>,
  script: RunScript
) =>
  Effect.gen(function* () {
    const store = yield* RunStore;
    const id = yield* makeBrandedId(AgentRunId, "arun");
    const startedAt = minutesAgo(context, script.startedMinutesAgo);
    const gap =
      (script.durationMinutes * 60_000) / Math.max(script.events.length - 1, 1);
    const at = (index: number) =>
      new Date(startedAt.getTime() + Math.round(index * gap));
    const source: RunSource =
      script.threaded && thread !== undefined
        ? {
            _tag: "ChatThread",
            conversationId: toConversationId(thread.conversationId),
            threadRootId: toExternalId(thread.threadRootId),
            label: "#eng",
          }
        : { _tag: "Direct" };
    const run = { id, organizationId: context.owner.organizationId };
    yield* store
      .create({
        ...run,
        requesterUserId: context.owner.userId,
        connectionId,
        access: "key",
        harness: "fake",
        title: script.title,
        target: { id: "demo", label: REPOSITORY.full },
        state: "queued",
        externalId: `fake_seed_${script.slug}`,
        externalUrl: null,
        source,
        bound: false,
        cursor: null,
      })
      .pipe(asOf(startedAt));
    yield* Effect.forEach(
      script.events,
      (event, index) =>
        store
          .append(run, [
            {
              event,
              key: event._tag === "PullRequest" ? `pr:${event.url}` : null,
            },
          ])
          .pipe(asOf(at(index))),
      { discard: true }
    );
    yield* store.stop(id);
  });

const seedIdentities = (context: DemoContext, principal: Member) =>
  Effect.gen(function* () {
    const identities = yield* AgentIdentities;
    const engineering = yield* engineeringThread(context);
    const drafts: readonly IdentityDraft[] = [
      {
        name: "Scout",
        handle: "scout",
        instructions:
          "Triage Charlie's inbox each morning. Surface investor and customer replies first and summarise anything that needs a decision.",
        permissions: ["messages:read", "events:read", "search:read"],
        reach: { _tag: "Owner" },
        audience: "owner",
      },
      {
        name: "Ledger",
        handle: "ledger",
        instructions:
          "Answer billing questions in Slack. Look up invoices, credits and renewals for customers like NVIDIA and Shopify, and never change anything.",
        permissions: [
          "messages:read",
          "messages:write",
          "people:read",
          "search:read",
        ],
        reach:
          engineering === undefined
            ? { _tag: "Owner" }
            : {
                _tag: "Channels",
                conversationIds: [toConversationId(engineering.conversationId)],
              },
        audience: "org",
      },
    ];
    const created = yield* Effect.forEach(drafts, (draft) =>
      identities.create(principal, draft)
    ).pipe(Effect.orDie);
    return created;
  });

const insertKeys = (context: DemoContext, ledgerId: string | undefined) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const keys = [
      {
        name: "Datadog: invoice alerts",
        scopes: ["messages:read", "messages:write"] as const,
        createdMinutesAgo: 60 * 24 * 21,
        usedMinutesAgo: 95,
        identityId: ledgerId,
      },
      {
        name: "Daniel's CLI",
        scopes: ["messages:read", "documents:read", "search:read"] as const,
        createdMinutesAgo: 60 * 24 * 9,
        usedMinutesAgo: 60 * 26,
        identityId: undefined,
      },
    ];
    const rows = yield* Effect.forEach(keys, (key) =>
      Effect.map(randomCrockford(32), (body) => {
        const id = `key_${body}`;
        return {
          id,
          name: key.name,
          start: `avz_${body.slice(0, 4)}`,
          prefix: "avz_",
          key: `demo-hash-${id}`,
          referenceId: context.owner.userId,
          requestCount: 140,
          lastRequest: minutesAgo(context, key.usedMinutesAgo),
          createdAt: minutesAgo(context, key.createdMinutesAgo),
          updatedAt: minutesAgo(context, key.usedMinutesAgo),
          permissions: JSON.stringify(scopesToPermissions([...key.scopes])),
          metadata: JSON.stringify({
            organizationId: context.owner.organizationId,
            ...(key.identityId === undefined
              ? {}
              : { identityId: key.identityId }),
          }),
        };
      })
    );
    yield* Effect.promise(() => db.insert(apikey).values(rows));
  });

export const seedAgents = (context: DemoContext) =>
  Effect.gen(function* () {
    const principal = yield* ownerMember(context);
    const connectionId = yield* connectScripted(context, principal);
    const thread = yield* engineeringThread(context);
    yield* Effect.forEach(
      RUN_SCRIPTS,
      (script) => seedRun(context, connectionId, thread, script),
      { discard: true }
    );
    const [, ledger] = yield* seedIdentities(context, principal);
    yield* insertKeys(context, ledger?.id);
  });
