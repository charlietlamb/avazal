import { keyHint } from "@avazal/agents/repositories/harness-keys";
import {
  SealedCredentials,
  SealedRunEvents,
  SealedRuns,
} from "@avazal/agents/repositories/sealed-rows";
import {
  AgentIdentities,
  AgentIdentitiesLive,
} from "@avazal/auth/repositories/agent-identities";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  agentCredential,
  agentRun,
  agentRunEvent,
  apikey,
  chatConversation,
  chatMessage,
  member,
} from "@avazal/db/schema";
import { scopesToPermissions } from "@avazal/schema/agents/agent-scopes";
import type { IdentityDraft } from "@avazal/schema/agents/identity";
import { AgentCredentialId, AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { RunSource } from "@avazal/schema/agents/runs/run";
import { toConversationId, toExternalId } from "@avazal/schema/chat/ids";
import {
  makeBrandedId,
  makeId,
  randomCrockford,
} from "@avazal/schema/ids/make-id";
import { Member } from "@avazal/schema/principal";
import { and, desc, eq } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { RUN_SCRIPTS, type RunScript } from "./agent-runs";
import { type DemoContext, minutesAgo } from "./context";
import { REPOSITORY } from "./story";

export const AgentsSeedLive = AgentIdentitiesLive;

const SCRIPTED_KEY = "fake_e2e_key_1234";
const ENGINEERING_CHANNEL = "C0ENG";

const insertCredential = (context: DemoContext) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const id = yield* makeBrandedId(AgentCredentialId, "acred");
    const at = minutesAgo(context, 60 * 24 * 6);
    const rows = yield* sealed.seal(SealedCredentials, [
      {
        id,
        organizationId: context.owner.organizationId,
        ownerUserId: context.owner.userId,
        harness: "fake",
        label: "Scripted",
        principal: "Scripted agent",
        hint: keyHint(SCRIPTED_KEY),
        shared: false,
        status: "ok",
        targets: [
          { id: "demo", label: "acme/demo" },
          { id: "docs", label: "acme/docs" },
        ],
        createdAt: at,
        updatedAt: at,
        secret: SCRIPTED_KEY,
      },
    ]);
    yield* Effect.promise(() => db.insert(agentCredential).values(rows));
    return id;
  });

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

const insertRun = (
  context: DemoContext,
  credentialId: AgentCredentialId,
  thread: Effect.Effect.Success<ReturnType<typeof engineeringThread>>,
  script: RunScript
) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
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
    const organizationId = context.owner.organizationId;
    const runRows = yield* sealed.seal(SealedRuns, [
      {
        id,
        organizationId,
        requesterUserId: context.owner.userId,
        credentialId,
        harness: "fake",
        title: script.title,
        target: { id: "demo", label: REPOSITORY.full },
        state: script.state,
        externalId: `fake_seed_${script.slug}`,
        externalUrl: null,
        source,
        bound: false,
        reply: null,
        cursor: null,
        lastSeq: script.events.length,
        watch: false,
        leaseOwner: null,
        leaseUntil: null,
        createdAt: startedAt,
        updatedAt: at(script.events.length - 1),
      },
    ]);
    yield* Effect.promise(() => db.insert(agentRun).values(runRows));
    const eventRows = yield* Effect.forEach(script.events, (event, index) =>
      Effect.map(makeId("arev"), (eventId) => ({
        id: eventId,
        organizationId,
        runId: id,
        seq: index + 1,
        key: event._tag === "PullRequest" ? `pr:${event.url}` : null,
        at: at(index),
        event,
      }))
    );
    const sealedEvents = yield* sealed.seal(SealedRunEvents, eventRows);
    yield* Effect.promise(() => db.insert(agentRunEvent).values(sealedEvents));
  });

const seedIdentities = (context: DemoContext) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const identities = yield* AgentIdentities;
    const [owner] = yield* Effect.promise(() =>
      db
        .select({ id: member.id, role: member.role })
        .from(member)
        .where(
          and(
            eq(member.organizationId, context.owner.organizationId),
            eq(member.userId, context.owner.userId)
          )
        )
    );
    const principal = Schema.decodeUnknownSync(Member)({
      _tag: "Member",
      userId: context.owner.userId,
      organizationId: context.owner.organizationId,
      memberId: owner?.id,
      role: owner?.role,
    });
    const engineering = yield* engineeringThread(context);
    const drafts: readonly IdentityDraft[] = [
      {
        name: "Scout",
        handle: "scout",
        instructions:
          "Triage Charlie's inbox each morning. Surface investor and customer replies first and summarise anything that needs a decision.",
        permissions: ["mail:read", "calendar:read", "search:read"],
        reach: { _tag: "Owner" },
        audience: "owner",
      },
      {
        name: "Ledger",
        handle: "ledger",
        instructions:
          "Answer billing questions in Slack. Look up invoices, credits and renewals for customers like Northwind and Harbor, and never change anything.",
        permissions: [
          "chat:read",
          "chat:write",
          "contacts:read",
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
        name: "Zapier: invoice alerts",
        scopes: ["chat:read", "chat:write"] as const,
        createdMinutesAgo: 60 * 24 * 21,
        usedMinutesAgo: 95,
        identityId: ledgerId,
      },
      {
        name: "Daniel's CLI",
        scopes: ["mail:read", "documents:read", "search:read"] as const,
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
    const credentialId = yield* insertCredential(context);
    const thread = yield* engineeringThread(context);
    yield* Effect.forEach(
      RUN_SCRIPTS,
      (script) => insertRun(context, credentialId, thread, script),
      { discard: true }
    );
    const [, ledger] = yield* seedIdentities(context);
    yield* insertKeys(context, ledger?.id);
  });
