import { expect } from "bun:test";
import { ChatReads, ChatReadsLive } from "@avazal/chat/repositories/chat-reads";
import { Database } from "@avazal/db/client";
import { chatConversation } from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/fakes/slack/workspace/default-workspace";
import { toConversationId, toWorkspaceId } from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { and, eq, isNull } from "drizzle-orm";
import { Effect } from "effect";
import { ChatSync } from "../../src/services/chat-sync";
import { ChatImportSettings } from "../../src/services/imports/import-settings";
import { connect, drainJobs, harness, takeJobs } from "../harness";

const { alice, bob } = DEFAULT_WORKSPACE;
const EMPTY = "C0EMPTY";

const conversations = (organizationId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({
          externalId: chatConversation.externalId,
          workspaceId: chatConversation.workspaceId,
          kind: chatConversation.kind,
          latestAt: chatConversation.latestMessageAt,
          progressAt: chatConversation.backfillProgressAt,
        })
        .from(chatConversation)
        .where(eq(chatConversation.organizationId, organizationId))
    )
  );

const forgetBackfill = (organizationId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .update(chatConversation)
        .set({
          backfillPageToken: null,
          backfillProgressAt: null,
          backfillCompletedAt: null,
          backfillClaimedBy: null,
        })
        .where(eq(chatConversation.organizationId, organizationId))
    )
  );

it.live(harness(true), 60_000)("sync progress", (it) => {
  it.effect("workspace progress only counts eligible Slack history", () =>
    Effect.gen(function* () {
      const session = yield* connect("progress_selected", bob);
      const reads = yield* ChatReads;
      const imports = yield* ChatImportSettings;
      const connection = Effect.map(reads.workspaces(session), (rows) =>
        rows.find((row) => row.account.id === session.accountId)
      );
      const linked = yield* connection;
      if (linked === undefined || session.accountId === undefined) {
        throw new Error("Expected a Slack connection");
      }
      const { id: workspaceId } = linked.workspace;
      expect(linked.workspace.status).toBe("connecting");
      expect(linked.sync).toBeNull();
      yield* imports.setMode(workspaceId, "selected");
      yield* drainJobs();
      expect(yield* connection).toMatchObject({
        workspace: { status: "live" },
        sync: null,
      });

      const db = yield* Database;
      const [general] = yield* Effect.promise(() =>
        db
          .select({ id: chatConversation.id })
          .from(chatConversation)
          .where(
            and(
              eq(chatConversation.workspaceId, workspaceId),
              eq(chatConversation.externalId, DEFAULT_WORKSPACE.general)
            )
          )
      );
      yield* imports.setChannel(
        workspaceId,
        toConversationId(general?.id ?? ""),
        true,
        session.accountId
      );
      expect((yield* connection)?.sync).toEqual({
        conversations: 1,
        backfilled: 0,
        complete: 0,
      });
      yield* drainJobs();
      expect((yield* connection)?.sync).toEqual({
        conversations: 1,
        backfilled: 1,
        complete: 1,
      });
      const reached = Effect.map(
        conversations(session.organizationId),
        (rows) =>
          rows
            .filter((row) => row.progressAt !== null)
            .map((row) => row.externalId)
      );
      expect(yield* reached).toEqual([DEFAULT_WORKSPACE.general]);

      yield* imports.setMode(workspaceId, "all");
      const all = (yield* connection)?.sync;
      if (all == null) {
        throw new Error("Expected Slack history progress");
      }
      expect(all.conversations).toBeGreaterThan(1);
      expect(all).toMatchObject({ backfilled: 1, complete: 1 });
      yield* drainJobs();
      expect((yield* connection)?.sync).toEqual({
        conversations: all.conversations,
        backfilled: all.conversations,
        complete: all.conversations,
      });
      expect(yield* reached).not.toContain(DEFAULT_WORKSPACE.secret);
    }).pipe(Effect.provide(ChatReadsLive))
  );

  it.effect("an empty conversation finishes its recent-history load", () =>
    Effect.gen(function* () {
      const fake = yield* SlackFake;
      yield* fake.addConversation({
        id: EMPTY,
        kind: "public_channel",
        name: "empty",
        members: [alice, bob],
        externalHost: "T0PARTNER",
      });
      const { organizationId } = yield* connect("progress_empty", alice);
      yield* drainJobs();
      const db = yield* Database;
      const unfinished = yield* Effect.promise(() =>
        db
          .select({ externalId: chatConversation.externalId })
          .from(chatConversation)
          .where(
            and(
              eq(chatConversation.organizationId, organizationId),
              isNull(chatConversation.backfillCompletedAt)
            )
          )
      );
      expect(unfinished).toEqual([]);
    })
  );

  it.effect(
    "history loads conversations with no known messages before older channels",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        yield* fake.addConversation({
          id: EMPTY,
          kind: "public_channel",
          name: "empty",
          members: [alice, bob],
        });
        const { organizationId } = yield* connect("progress_order", alice);
        yield* drainJobs();
        yield* forgetBackfill(organizationId);
        const [first] = yield* conversations(organizationId);
        const workspaceId = toWorkspaceId(first?.workspaceId ?? "");
        const sync = yield* ChatSync;
        const loaded = () =>
          Effect.map(conversations(organizationId), (rows) =>
            rows.some((row) => row.externalId === EMPTY && row.progressAt)
          );
        let steps = 0;
        while (!(yield* loaded()) && steps < 50) {
          yield* sync.handle({ _tag: "ChatHistoryStep", workspaceId });
          yield* takeJobs;
          steps += 1;
        }
        const channelsLoadedFirst = (yield* conversations(organizationId))
          .filter(
            (row) =>
              row.externalId !== EMPTY &&
              row.kind === "channel" &&
              row.latestAt !== null &&
              row.progressAt !== null
          )
          .map((row) => row.externalId);
        expect(yield* loaded()).toBe(true);
        expect(channelsLoadedFirst).toEqual([]);
      })
  );
});
