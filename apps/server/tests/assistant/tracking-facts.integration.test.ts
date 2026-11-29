import { expect } from "bun:test";
import { generateKeyPairSync } from "node:crypto";
import { TrackingFacts } from "@avazal/ai/services/tracking/reply-facts";
import type { ChatChange } from "@avazal/chat/domain/changes";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import { Database } from "@avazal/db/client";
import {
  chatConversation,
  chatMessage,
  chatTracking,
  githubInstallation,
  member,
} from "@avazal/db/schema";
import { LinearFake } from "@avazal/fakes/linear/linear-fake";
import { id, plain, tsOf } from "@avazal/fixtures/chat-board-builders";
import { BOARD_ME } from "@avazal/fixtures/chat-boards";
import { LinearConnections } from "@avazal/linear/repositories/linear-connections";
import type { TrackingView } from "@avazal/schema/assistant/tracking";
import { MemberId } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { and, eq } from "drizzle-orm";
import { Clock, ConfigProvider, Effect } from "effect";
import { TrackingFactsLive } from "../../src/assistant/tracking-facts";
import { ChatApiHarness, signedInWithBoard } from "../chat/chat-read-harness";

const REPO = { id: 77, owner: { login: "acme" }, name: "app" };
const PULL_URL = "https://github.com/acme/app/pull/7";
const MESSAGE_COUNT = 12;
const ASK_INDEX = 3;
const NOT_ALPHANUMERIC = /[^A-Z0-9]/g;

const conversationChanges = (
  conversationId: string,
  shared: "none" | "external",
  baseMs: number
): readonly ChatChange[] => [
  {
    _tag: "ConversationUpserted",
    conversation: {
      externalId: id(conversationId),
      kind: "channel",
      name: conversationId.toLowerCase(),
      topic: null,
      purpose: null,
      dmMemberId: null,
      shared,
      archived: false,
      readOnly: false,
      postingRestricted: false,
      threadsRestricted: false,
      tabs: [],
      huddle: null,
    },
  },
  ...Array.from(
    { length: MESSAGE_COUNT },
    (_, index): ChatChange => ({
      _tag: "MessageUpserted",
      conversationId: id(conversationId),
      message: {
        id: tsOf(new Date(baseMs + index * 1000)),
        sentAt: new Date(baseMs + index * 1000),
        author: { _tag: "Member", memberId: BOARD_ME },
        kind: "message",
        system: null,
        content: plain(index === 0 ? "root ask" : `reply ${index}`),
        attachments: [],
        thread:
          index === 0
            ? null
            : {
                rootId: tsOf(new Date(baseMs)),
                replyCount: 0,
                replyMemberIds: [],
                latestReplyAt: null,
                broadcast: false,
                locked: false,
              },
        editedAt: null,
        restricted: null,
        fileIds: [],
      },
    })
  ),
];

const setup = (slug: string, shared: "none" | "external") =>
  Effect.gen(function* () {
    const { owner, workspaceId } = yield* signedInWithBoard(slug);
    const db = yield* Database;
    const now = yield* Clock.currentTimeMillis;
    const baseMs = Math.floor(now / 1000) * 1000 - 3_600_000;
    const externalId = `C0FACTS${slug.toUpperCase().replace(NOT_ALPHANUMERIC, "")}`;
    yield* (yield* ChatStore).apply(
      workspaceId,
      conversationChanges(externalId, shared, baseMs)
    );
    const [conversation] = yield* Effect.promise(() =>
      db
        .select({ id: chatConversation.id })
        .from(chatConversation)
        .where(
          and(
            eq(chatConversation.workspaceId, workspaceId),
            eq(chatConversation.externalId, externalId)
          )
        )
    );
    const conversationId = conversation?.id ?? "";
    const [row] = yield* Effect.promise(() =>
      db
        .select({ id: member.id })
        .from(member)
        .where(
          and(
            eq(member.organizationId, owner.organizationId),
            eq(member.userId, owner.userId)
          )
        )
    );
    const ref = (index: number) => ({
      source: "chat" as const,
      conversationId,
      id: tsOf(new Date(baseMs + index * 1000)),
    });
    const ownerId = MemberId.make(row?.id ?? "");
    const view = (extra: Partial<TrackingView> = {}): TrackingView => ({
      ref: ref(ASK_INDEX),
      stage: "shipped",
      owner: ownerId,
      working: false,
      ...extra,
    });
    return { db, owner, workspaceId, conversationId, ownerId, ref, view };
  });

type Scene = Effect.Effect.Success<ReturnType<typeof setup>>;

const track = (
  scene: Scene,
  values: Partial<typeof chatTracking.$inferInsert>
) =>
  Effect.promise(() =>
    scene.db.insert(chatTracking).values({
      organizationId: scene.owner.organizationId,
      conversationId: scene.conversationId,
      messageId: scene.ref(ASK_INDEX).id,
      workspaceId: scene.workspaceId,
      state: "claimed",
      source: "avazal",
      ownerMemberId: scene.ownerId,
      openedAt: new Date(),
      updatedAt: new Date(),
      ...values,
    })
  );

const factsOf = (
  tracking: TrackingView,
  config: ReadonlyMap<string, string> = new Map()
) =>
  Effect.flatMap(TrackingFacts, (service) => service.facts(tracking)).pipe(
    Effect.provide(TrackingFactsLive),
    Effect.withConfigProvider(ConfigProvider.fromMap(new Map(config)))
  );

const fakeGithub = (
  installation: string,
  pull: { title: string; body: string | null }
) =>
  Effect.acquireRelease(
    Effect.sync(() =>
      Bun.serve({
        hostname: "127.0.0.1",
        port: 0,
        fetch: (request) => {
          switch (new URL(request.url).pathname) {
            case `/app/installations/${installation}/access_tokens`:
              return Response.json({ token: "fixture" });
            case "/repos/acme/app":
              return Response.json(REPO);
            case "/repos/acme/app/pulls/7":
              return Response.json({
                id: 700,
                number: 7,
                state: "closed",
                merged: true,
                merged_at: "2026-01-01T00:00:00Z",
                merge_commit_sha: "merged",
                head: { ref: "fix", sha: "head", repo: REPO },
                base: { ref: "main", repo: REPO },
                ...pull,
              });
            default:
              return new Response(null, { status: 404 });
          }
        },
      })
    ),
    (server) => Effect.promise(() => server.stop(true))
  );

const githubConfig = (origin: string) => {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  return new Map([
    ["GITHUB_APP_ID", "1"],
    ["GITHUB_APP_SLUG", "fixture"],
    [
      "GITHUB_APP_PRIVATE_KEY",
      privateKey.export({ type: "pkcs8", format: "pem" }),
    ],
    ["GITHUB_API_ORIGIN", origin],
  ]);
};

const pullFacts = (
  scene: Scene,
  pull: { title: string; body: string | null }
) =>
  Effect.gen(function* () {
    const installation = crypto.randomUUID();
    yield* Effect.promise(() =>
      scene.db.insert(githubInstallation).values({
        id: installation,
        organizationId: scene.owner.organizationId,
        githubOwnerId: "1",
        repositoryIds: [String(REPO.id)],
        boundAt: new Date(),
      })
    );
    yield* track(scene, {
      pullRequestUrl: PULL_URL,
      pullRequestNumber: 7,
      repo: "acme/app",
    });
    const server = yield* fakeGithub(installation, pull);
    return yield* factsOf(
      scene.view({
        pullRequest: {
          url: PULL_URL,
          number: 7,
          repo: "acme/app",
          merged: true,
        },
      }),
      githubConfig(server.url.origin)
    );
  });

it.live(ChatApiHarness, 120_000)("tracking facts", (it) => {
  it.effect(
    "reads the ask, the last ten thread messages oldest first, the pull and the shared flag",
    () =>
      Effect.gen(function* () {
        const scene = yield* setup("facts-pr", "external");
        const facts = yield* pullFacts(scene, {
          title: "Fix the export crash",
          body: "Exports no longer crash on empty rows.",
        });
        expect(facts.ask).toBe(`reply ${ASK_INDEX}`);
        expect(facts.thread).toEqual(
          Array.from(
            { length: 10 },
            (_, index) => `reply ${index + MESSAGE_COUNT - 10}`
          )
        );
        expect(facts.work).toEqual({
          _tag: "Pull",
          title: "Fix the export crash",
          body: "Exports no longer crash on empty rows.",
        });
        expect(facts.shared).toBe(true);
        expect(facts.ownerName.length).toBeGreaterThan(0);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a private channel is not shared and a deleted reply is left out",
    () =>
      Effect.gen(function* () {
        const scene = yield* setup("facts-private", "none");
        yield* Effect.promise(() =>
          scene.db
            .update(chatMessage)
            .set({ deletedAt: new Date() })
            .where(
              and(
                eq(chatMessage.conversationId, scene.conversationId),
                eq(chatMessage.externalId, scene.ref(MESSAGE_COUNT - 1).id)
              )
            )
        );
        const facts = yield* pullFacts(scene, { title: "Fix", body: null });
        expect(facts.shared).toBe(false);
        expect(facts.thread.at(-1)).toBe(`reply ${MESSAGE_COUNT - 2}`);
        expect(facts.work).toEqual({ _tag: "Pull", title: "Fix" });
      }).pipe(Effect.scoped)
  );

  it.effect("reads an issue ask's title from the Linear issue", () =>
    Effect.gen(function* () {
      const scene = yield* setup("facts-issue", "none");
      const linear = yield* LinearFake;
      const issue = linear.addIssue({ title: "Exports crash on empty rows" });
      yield* (yield* LinearConnections).connect({
        code: linear.grantCode(),
        organizationId: scene.owner.organizationId,
        redirectUri: "http://localhost:3005/linear/callback",
        userId: scene.owner.userId,
      });
      yield* track(scene, { linearIssueId: issue.id });
      const facts = yield* factsOf(scene.view());
      expect(facts.work).toEqual({
        _tag: "Issue",
        title: "Exports crash on empty rows",
      });
    }).pipe(Effect.scoped)
  );

  it.effect("fails with DraftFailed when the tracked message is gone", () =>
    Effect.gen(function* () {
      const scene = yield* setup("facts-gone", "none");
      const failure = yield* Effect.flip(
        factsOf(
          scene.view({ ref: { ...scene.ref(ASK_INDEX), id: "1.000000" } })
        )
      );
      expect(failure._tag).toBe("DraftFailed");
    }).pipe(Effect.scoped)
  );
});
