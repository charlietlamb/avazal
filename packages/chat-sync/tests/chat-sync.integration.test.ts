import { expect } from "bun:test";
import { encodeChatJob } from "@avazal/chat/jobs";
import { Keyring } from "@avazal/crypto/keyring";
import { chatScope } from "@avazal/crypto/scope";
import { cellAad, sealedText } from "@avazal/crypto/sealed-column";
import { Database } from "@avazal/db/client";
import {
  chatAccount,
  chatConversation,
  chatMember,
  chatMembership,
  chatMessage,
  chatSyncState,
  chatWorkspace,
} from "@avazal/db/schema";
import { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat-ids";
import { SLACK_PROVIDER_ID } from "@avazal/slack/wire";
import { SlackFake } from "@avazal/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/slack-fake/default-workspace";
import { it } from "@avazal/testing/effect-test";
import { and, asc, eq, isNotNull } from "drizzle-orm";
import { Clock, Duration, Effect, Either, Option, Schema } from "effect";
import { ChatSync } from "../src/services/chat-sync";
import { ChatIngest } from "../src/services/ingest";
import {
  MAX_SEALED_PAYLOAD_BYTES,
  openIngestPayload,
  sealIngestPayload,
} from "../src/services/ingest-payload";
import { Reconcile } from "../src/services/reconcile";
import { Sweep } from "../src/services/sweep";
import {
  connect,
  drainJobs,
  harness,
  queuedJobs,
  signed,
  takeJobs,
} from "./harness";

const { alice, bob, general, secret, dm } = DEFAULT_WORKSPACE;
const toConversationId = Schema.decodeUnknownSync(ConversationId);
const toWorkspaceId = Schema.decodeUnknownSync(ChatWorkspaceId);

const workspaceOf = (organizationId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const keyring = yield* Keyring;
    const rows = yield* Effect.promise(() =>
      db
        .select({
          id: chatWorkspace.id,
          name: chatWorkspace.name,
          status: chatWorkspace.status,
        })
        .from(chatWorkspace)
        .where(eq(chatWorkspace.organizationId, organizationId))
    );
    return yield* Effect.forEach(rows, (row) =>
      Effect.map(keyring.forScope(chatScope(row.id)), (keys) => ({
        ...row,
        name: sealedText.open(
          keys,
          cellAad("chat_workspaces", "name", row.id),
          row.name
        ),
      }))
    );
  });

const conversationsOf = (workspaceId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    return yield* Effect.promise(() =>
      db
        .select({
          externalId: chatConversation.externalId,
          kind: chatConversation.kind,
        })
        .from(chatConversation)
        .where(eq(chatConversation.workspaceId, workspaceId))
        .orderBy(asc(chatConversation.externalId))
    );
  });

const messageIdsOf = (workspaceId: string, conversationExternalId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const rows = yield* Effect.promise(() =>
      db
        .select({
          id: chatMessage.externalId,
          deletedAt: chatMessage.deletedAt,
        })
        .from(chatMessage)
        .innerJoin(
          chatConversation,
          eq(chatConversation.id, chatMessage.conversationId)
        )
        .where(
          and(
            eq(chatMessage.workspaceId, workspaceId),
            eq(chatConversation.externalId, conversationExternalId)
          )
        )
        .orderBy(asc(chatMessage.externalId))
    );
    return rows;
  });

const historyOf = (channel: string) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    const token = yield* fake.grantToken(alice);
    const response = yield* Effect.promise(() =>
      fetch(
        `${fake.apiUrl}/conversations.history?channel=${channel}&limit=200`,
        {
          headers: { authorization: `Bearer ${token}` },
        }
      ).then((reply) => reply.json() as Promise<{ messages: { ts: string }[] }>)
    );
    return response.messages.map((message) => message.ts).toSorted();
  });

const connected = (slug: string) =>
  Effect.gen(function* () {
    const linked = yield* connect(slug, alice);
    yield* drainJobs();
    const [workspace] = yield* workspaceOf(linked.organizationId);
    if (workspace === undefined) {
      return yield* Effect.die("workspace missing");
    }
    return { ...linked, workspaceId: toWorkspaceId(workspace.id) };
  });

it.live(harness(true), 60_000)("chat sync against slack-fake", (it) => {
  it.effect("connect syncs members, conversations and every message", () =>
    Effect.gen(function* () {
      const linked = yield* connect("chatsync_connect", alice);
      const firstJobs = yield* takeJobs;
      expect(firstJobs.map((job) => job._tag)).toEqual(["ChatWorkspaceSync"]);
      const db = yield* Database;
      const [placeholder] = yield* workspaceOf(linked.organizationId);
      expect(placeholder?.status).toBe("connecting");

      const sync = yield* ChatSync;
      yield* Effect.forEach(firstJobs, sync.handle, { discard: true });
      const ran = yield* drainJobs();
      expect(ran).toContain("ChatRefreshReads");
      expect(ran.filter((tag) => tag === "ChatBackfill").length).toBe(4);

      const [workspace] = yield* workspaceOf(linked.organizationId);
      expect(workspace?.name).toBe("Fake Workspace");
      expect(workspace?.status).toBe("live");
      const workspaceId = workspace?.id ?? "";
      expect(yield* conversationsOf(workspaceId)).toEqual(
        [
          { externalId: general, kind: "channel" },
          { externalId: secret, kind: "private" },
          { externalId: dm, kind: "dm" },
        ].toSorted((a, b) => a.externalId.localeCompare(b.externalId))
      );

      const members = yield* Effect.promise(() =>
        db
          .select({ id: chatMember.externalId })
          .from(chatMember)
          .where(eq(chatMember.workspaceId, workspaceId))
          .orderBy(asc(chatMember.externalId))
      );
      expect(members.map((member) => member.id)).toEqual([
        alice,
        bob,
        "USLACK",
      ]);

      const stored = yield* messageIdsOf(workspaceId, general);
      const topLevel = yield* historyOf(general);
      for (const ts of topLevel) {
        expect(stored.map((row) => row.id)).toContain(ts);
      }
      const memberships = yield* Effect.promise(() =>
        db
          .select({ id: chatMembership.conversationId })
          .from(chatMembership)
          .where(eq(chatMembership.workspaceId, workspaceId))
      );
      expect(memberships.length).toBe(3);
    })
  );

  it.effect("a signed event lands once, duplicates and forgeries drop", () =>
    Effect.gen(function* () {
      const { workspaceId } = yield* connected("chatsync_events");
      const fake = yield* SlackFake;
      const ingest = yield* ChatIngest;
      yield* fake.setAutoEvents(false);
      const posted = yield* fake.post({
        channel: general,
        user: bob,
        text: "fresh from the webhook",
      });
      const now = yield* Clock.currentTimeMillis;
      const request = signed(posted.envelope, now);

      const first = yield* ingest.receive(SLACK_PROVIDER_ID, request, {
        trusted: false,
      });
      const retried = yield* ingest.receive(
        SLACK_PROVIDER_ID,
        signed(posted.envelope, now, 1),
        { trusted: false }
      );
      const forged = yield* ingest
        .receive(
          SLACK_PROVIDER_ID,
          { ...request, rawBody: request.rawBody.replace("fresh", "forged") },
          { trusted: false }
        )
        .pipe(Effect.flip);
      const stale = yield* ingest
        .receive(SLACK_PROVIDER_ID, signed(posted.envelope, now - 600_000), {
          trusted: false,
        })
        .pipe(Effect.flip);
      expect(first.enqueued).toBeGreaterThanOrEqual(1);
      expect(retried.enqueued).toBe(0);
      expect([forged._tag, stale._tag]).toEqual([
        "InvalidSignature",
        "InvalidSignature",
      ]);
      const queued = (yield* queuedJobs).filter(
        (job) => job._tag === "ChatIngest"
      );
      expect(queued.length).toBeGreaterThanOrEqual(1);
      for (const job of queued) {
        expect(encodeChatJob(job).includes("fresh from the webhook")).toBe(
          false
        );
      }

      yield* drainJobs();
      const stored = yield* messageIdsOf(workspaceId, general);
      expect(stored.map((row) => row.id)).toContain(posted.ts);
    })
  );

  it.effect(
    "a sealed payload opens only for its own delivery and an oversized event is not enqueued",
    () =>
      Effect.gen(function* () {
        const { workspaceId } = yield* connected("chatsync_payload");
        const fake = yield* SlackFake;
        const ingest = yield* ChatIngest;
        const keys = yield* (yield* Keyring).forScope(chatScope(workspaceId));
        yield* fake.setAutoEvents(false);
        const ref = { workspaceId, deliveryId: "Ev0OWN" };
        const sealed = yield* sealIngestPayload(keys, ref, "payload body");
        const moved = Either.try(() =>
          openIngestPayload(
            keys,
            { workspaceId, deliveryId: "Ev0OTHER" },
            sealed
          )
        );

        const before = (yield* queuedJobs).length;
        const huge = yield* fake.post({
          channel: general,
          user: bob,
          text: "y".repeat(MAX_SEALED_PAYLOAD_BYTES),
        });
        const received = yield* ingest.receive(
          SLACK_PROVIDER_ID,
          signed(huge.envelope, yield* Clock.currentTimeMillis),
          { trusted: false }
        );

        expect(openIngestPayload(keys, ref, sealed)).toBe("payload body");
        expect(Either.isLeft(moved)).toBe(true);
        expect(received.enqueued).toBe(0);
        expect((yield* queuedJobs).length).toBe(before);
      })
  );

  it.effect("url verification answers the challenge", () =>
    Effect.gen(function* () {
      const now = yield* Clock.currentTimeMillis;
      const received = yield* (yield* ChatIngest).receive(
        SLACK_PROVIDER_ID,
        signed({ type: "url_verification", challenge: "abc123" }, now),
        { trusted: false }
      );
      expect(Option.getOrNull(received.challenge)).toBe("abc123");
    })
  );

  it.effect("reconcile tombstones a delete the events missed", () =>
    Effect.gen(function* () {
      const { workspaceId } = yield* connected("chatsync_reconcile");
      const fake = yield* SlackFake;
      const db = yield* Database;
      const [target] = yield* historyOf(general);
      yield* fake.setAutoEvents(false);
      yield* fake.remove(general, target ?? "");
      const [conversation] = yield* Effect.promise(() =>
        db
          .select({ id: chatConversation.id })
          .from(chatConversation)
          .where(
            and(
              eq(chatConversation.workspaceId, workspaceId),
              eq(chatConversation.externalId, general)
            )
          )
      );
      yield* (yield* Reconcile).reconcile(toConversationId(conversation?.id));
      const stored = yield* messageIdsOf(workspaceId, general);
      const row = stored.find((message) => message.id === target);
      expect(row?.deletedAt).not.toBeNull();
    })
  );

  it.effect("tokens_revoked deletes the account and its workspace", () =>
    Effect.gen(function* () {
      const { workspaceId, accountId } = yield* connected("chatsync_revoke");
      const fake = yield* SlackFake;
      const db = yield* Database;
      const envelope = yield* fake.revoke(alice);
      const now = yield* Clock.currentTimeMillis;
      yield* (yield* ChatIngest).receive(
        SLACK_PROVIDER_ID,
        signed(envelope, now),
        { trusted: false }
      );
      yield* drainJobs();
      const accounts = yield* Effect.promise(() =>
        db
          .select({ status: chatAccount.status })
          .from(chatAccount)
          .where(eq(chatAccount.id, accountId ?? ""))
      );
      const workspaces = yield* Effect.promise(() =>
        db
          .select({ id: chatWorkspace.id })
          .from(chatWorkspace)
          .where(eq(chatWorkspace.id, workspaceId))
      );
      const leftovers = yield* Effect.promise(() =>
        db
          .select({ id: chatMessage.externalId })
          .from(chatMessage)
          .where(eq(chatMessage.workspaceId, workspaceId))
      );
      expect([accounts.length, workspaces.length, leftovers.length]).toEqual([
        0, 0, 0,
      ]);
    })
  );

  it.effect(
    "sweep resumes stuck connects and stalled backfills, skipping providers without an adapter",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const sweep = yield* Sweep;
        const now = yield* Clock.currentTimeMillis;
        const stuck = yield* connect("chatsync_sweep_stuck", alice);
        yield* takeJobs;
        const [placeholder] = yield* workspaceOf(stuck.organizationId);
        const stuckId = placeholder?.id ?? "";
        yield* Effect.promise(() =>
          db
            .update(chatWorkspace)
            .set({ updatedAt: new Date(now - Duration.toMillis("10 minutes")) })
            .where(eq(chatWorkspace.id, stuckId))
        );
        const { workspaceId } = yield* connected("chatsync_sweep_active");
        yield* Effect.promise(() =>
          db
            .update(chatConversation)
            .set({ latestMessageAt: new Date(now) })
            .where(eq(chatConversation.workspaceId, workspaceId))
        );
        const sweptFor = (id: string) =>
          Effect.gen(function* () {
            yield* sweep.sweep();
            return (yield* takeJobs)
              .filter((job) => "workspaceId" in job && job.workspaceId === id)
              .map((job) => job._tag);
          });

        expect(yield* sweptFor(stuckId)).toEqual(["ChatWorkspaceSync"]);
        expect(yield* sweptFor(workspaceId)).toEqual([
          "ChatReconcile",
          "ChatReconcile",
          "ChatReconcile",
        ]);
        yield* Effect.promise(() =>
          db
            .update(chatSyncState)
            .set({
              backfillCompletedAt: null,
              backfillProgressAt: new Date(
                now - Duration.toMillis("10 minutes")
              ),
            })
            .where(eq(chatSyncState.workspaceId, workspaceId))
        );
        expect(yield* sweptFor(workspaceId)).toEqual([
          "ChatBackfill",
          "ChatReconcile",
          "ChatReconcile",
          "ChatReconcile",
        ]);
        yield* Effect.promise(() =>
          db
            .update(chatWorkspace)
            .set({ provider: "teams" })
            .where(eq(chatWorkspace.id, workspaceId))
        );
        expect(yield* sweptFor(workspaceId)).toEqual([]);
      })
  );

  it.effect("rate limits with Retry-After are waited out", () =>
    Effect.gen(function* () {
      const fake = yield* SlackFake;
      yield* fake.rateLimit("users.list", "1 second", { calls: 1 });
      const { workspaceId } = yield* connected("chatsync_ratelimit");
      const calls = (yield* fake.requests()).filter(
        (request) => request.method === "users.list"
      );
      expect(calls.length).toBeGreaterThanOrEqual(2);
      const db = yield* Database;
      const members = yield* Effect.promise(() =>
        db
          .select({ id: chatMember.externalId })
          .from(chatMember)
          .where(
            and(
              eq(chatMember.workspaceId, workspaceId),
              isNotNull(chatMember.externalId)
            )
          )
      );
      expect(members.length).toBe(3);
    })
  );
});

it.live(harness(false), 60_000)("unlisted history budget", (it) => {
  it.effect("a second history page within a minute is deferred", () =>
    Effect.gen(function* () {
      yield* connect("chatsync_unlisted", alice);
      const failure = yield* drainJobs().pipe(Effect.flip);
      expect(failure._tag).toBe("RateLimited");
      expect(
        failure._tag === "RateLimited" &&
          Duration.toSeconds(failure.retryAfter) > 30
      ).toBe(true);
    })
  );
});
