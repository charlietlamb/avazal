import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { chatConversation } from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/fakes/slack/workspace/default-workspace";
import { toWorkspaceId } from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { and, eq, isNull } from "drizzle-orm";
import { Effect } from "effect";
import { ChatSync } from "../../src/services/chat-sync";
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
