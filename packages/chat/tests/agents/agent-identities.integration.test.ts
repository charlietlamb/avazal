import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import {
  account,
  agentIdentity,
  agentThread,
  chatBotGrant,
  chatConversation,
  chatWorkspace,
} from "@avazal/db/schema";
import type { AgentIdentityId } from "@avazal/schema/agents/identity";
import type { ConversationId } from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { and, eq } from "drizzle-orm";
import { Effect, Layer, Option, TestClock } from "effect";
import {
  ChatBotGrants,
  ChatBotGrantsLive,
} from "../../src/repositories/accounts/chat-bot-grants";
import {
  AgentThreads,
  AgentThreadsLive,
} from "../../src/repositories/agents/agent-threads";
import {
  IdentityDirectory,
  IdentityDirectoryLive,
} from "../../src/repositories/agents/identity-directory";
import {
  ChatTestLive,
  conversation,
  setUpWorkspace,
  x,
} from "../chat-fixtures";

const TestLive = Layer.mergeAll(
  AgentThreadsLive,
  IdentityDirectoryLive,
  ChatBotGrantsLive
).pipe(Layer.provideMerge(ChatTestLive));

const seedIdentity = (
  organizationId: string,
  ownerUserId: string,
  handle: string,
  overrides: Partial<typeof agentIdentity.$inferInsert> = {}
) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(async () => {
      const id = `agid_${organizationId}_${handle}` as AgentIdentityId;
      await db.insert(agentIdentity).values({
        id,
        organizationId,
        ownerUserId,
        name: handle[0]?.toUpperCase() + handle.slice(1),
        handle,
        picture: `p_${organizationId}_${handle}`,
        permissions: [],
        reach: { _tag: "Owner" },
        audience: "org",
        createdAt: new Date(0),
        updatedAt: new Date(0),
        ...overrides,
      });
      return id;
    })
  );

const channelIn = (
  workspace: Effect.Effect.Success<ReturnType<typeof setUpWorkspace>>,
  externalId: string
) =>
  Effect.gen(function* () {
    const db = yield* Database;
    yield* workspace.apply([conversation(x(externalId))]);
    const [row] = yield* Effect.promise(() =>
      db
        .select({ id: chatConversation.id })
        .from(chatConversation)
        .where(
          and(
            eq(chatConversation.workspaceId, workspace.workspaceId),
            eq(chatConversation.externalId, externalId)
          )
        )
    );
    return row?.id as ConversationId;
  });

it.effect(
  "a thread belongs to the identity that spoke there last, and deleting it frees the thread",
  () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const threads = yield* AgentThreads;
      const workspace = yield* setUpWorkspace("agentthreads");
      const { organizationId, userId } = workspace.owner;
      const conversationId = yield* channelIn(workspace, "C0THREADS");
      const claude = yield* seedIdentity(organizationId, userId, "claude");
      const codex = yield* seedIdentity(organizationId, userId, "codex");
      const thread = { organizationId, conversationId, rootId: "1700.0001" };

      expect(yield* threads.ownerOf(thread)).toEqual(Option.none());
      yield* threads.claim(claude, thread);
      expect(yield* threads.ownerOf(thread)).toEqual(Option.some(claude));
      yield* TestClock.adjust("1 second");
      yield* threads.claim(codex, thread);
      expect(yield* threads.ownerOf(thread)).toEqual(Option.some(codex));
      yield* TestClock.adjust("1 second");
      yield* threads.claim(claude, thread);
      expect(yield* threads.ownerOf(thread)).toEqual(Option.some(claude));

      yield* Effect.promise(() =>
        db.delete(agentIdentity).where(eq(agentIdentity.id, claude))
      );
      expect(yield* threads.ownerOf(thread)).toEqual(Option.some(codex));
    }).pipe(Effect.provide(TestLive))
);

it.effect("an identity cannot claim a thread in another org", () =>
  Effect.gen(function* () {
    const db = yield* Database;
    const threads = yield* AgentThreads;
    const home = yield* setUpWorkspace("agentthreadhome");
    const away = yield* setUpWorkspace("agentthreadaway");
    const conversationId = yield* channelIn(away, "C0AWAY");
    const claude = yield* seedIdentity(
      home.owner.organizationId,
      home.owner.userId,
      "claude"
    );
    yield* threads.claim(claude, {
      organizationId: away.owner.organizationId,
      conversationId,
      rootId: "1700.0001",
    });
    expect(yield* Effect.promise(() => db.select().from(agentThread))).toEqual(
      []
    );
  }).pipe(Effect.provide(TestLive))
);

it.effect(
  "each Slack message wakes identities once across the bot and the mirror",
  () =>
    Effect.gen(function* () {
      const threads = yield* AgentThreads;
      const workspace = yield* setUpWorkspace("agentwakes");
      const conversationId = yield* channelIn(workspace, "C0WAKES");
      const { organizationId } = workspace.owner;
      expect(
        yield* threads.firstWake(organizationId, conversationId, "1700.0001")
      ).toBe(true);
      expect(
        yield* threads.firstWake(organizationId, conversationId, "1700.0001")
      ).toBe(false);
      expect(
        yield* threads.firstWake(organizationId, conversationId, "1700.0002")
      ).toBe(true);
    }).pipe(Effect.provide(TestLive))
);

it.effect("only enabled identities of the org are routable", () =>
  Effect.gen(function* () {
    const directory = yield* IdentityDirectory;
    const workspace = yield* setUpWorkspace("agentdirectory");
    const other = yield* setUpWorkspace("agentdirectoryother");
    const { organizationId, userId } = workspace.owner;
    const claude = yield* seedIdentity(organizationId, userId, "claude", {
      audience: "owner",
    });
    yield* seedIdentity(organizationId, userId, "codex", { enabled: false });
    yield* seedIdentity(
      other.owner.organizationId,
      other.owner.userId,
      "devin"
    );
    expect(yield* directory.routable(organizationId)).toEqual([
      {
        id: claude,
        name: "Claude",
        handle: "claude",
        audience: "owner",
        ownerUserId: userId,
      },
    ]);
  }).pipe(Effect.provide(TestLive))
);

it.effect(
  "bot grants record their scopes and bot user, and report which workspaces need a reinstall",
  () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const grants = yield* ChatBotGrants;
      const workspace = yield* setUpWorkspace("agentbotscopes");
      const bare = yield* setUpWorkspace("agentbotbare");
      const { organizationId, userId } = workspace.owner;
      yield* Effect.promise(async () => {
        await db
          .update(chatWorkspace)
          .set({ provider: "slack" })
          .where(eq(chatWorkspace.id, workspace.workspaceId));
        await db.insert(account).values({
          id: "bot-scopes-fixture",
          accountId: "T0agentbotscopes:U0ME",
          providerId: "slack-connect",
          userId,
          scope: "chat:write,chat:write.customize",
          accessToken: "encrypted-fixture-value",
          createdAt: new Date(0),
          updatedAt: new Date(0),
        });
      });
      expect(
        yield* grants.link(
          {
            authAccountId: "bot-scopes-fixture",
            identity: {
              workspaceExternalId: x("T0agentbotscopes"),
              memberId: x("U0ME"),
            },
            userId,
          },
          organizationId
        )
      ).toBe(true);

      expect(yield* grants.uninspected()).toEqual(["bot-scopes-fixture"]);
      expect(yield* grants.scopesIn(organizationId)).toEqual([
        {
          workspaceId: workspace.workspaceId,
          scopes: ["chat:write", "chat:write.customize"],
        },
      ]);
      expect(yield* grants.scopesIn(bare.owner.organizationId)).toEqual([]);

      yield* grants.refresh("bot-scopes-fixture", {
        botUserId: x("U0AVAZALBOT"),
        scopes: ["chat:write", "app_mentions:read", "im:history"],
      });

      expect(yield* grants.uninspected()).toEqual([]);
      expect(yield* grants.botOf(workspace.workspaceId)).toEqual(
        Option.some({
          authAccountId: "bot-scopes-fixture",
          botUserId: x("U0AVAZALBOT"),
        })
      );
      expect(yield* grants.scopesIn(organizationId)).toEqual([
        {
          workspaceId: workspace.workspaceId,
          scopes: ["chat:write", "app_mentions:read", "im:history"],
        },
      ]);
      expect(
        (yield* Effect.promise(() => db.select().from(chatBotGrant)))[0]
          ?.botUserId
      ).toBe("U0AVAZALBOT");
    }).pipe(Effect.provide(TestLive))
);
