import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { chatLater, chatMessage } from "@avazal/db/schema";
import type {
  LaterState,
  SavedSource,
} from "@avazal/schema/chat/messages/saved";
import { it } from "@avazal/testing/effect-test";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { Effect } from "effect";
import { ChatApiHarness } from "./chat-read-harness";
import { connectSlack, SLACK } from "./chat-write-harness";

const SAVED_AT = "2026-11-01T10:00:00.000Z";
const REMIND_AT = "2030-01-01T09:00:00.000Z";

const laterRows = (conversationId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    return yield* Effect.promise(() =>
      db
        .select({
          messageId: chatLater.messageId,
          state: chatLater.state,
          source: chatLater.source,
          remindAt: chatLater.remindAt,
        })
        .from(chatLater)
        .where(eq(chatLater.conversationId, conversationId))
        .orderBy(asc(chatLater.messageId))
    );
  });

const topLevelIn = (conversationId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const rows = yield* Effect.promise(() =>
      db
        .select({ id: chatMessage.externalId })
        .from(chatMessage)
        .where(
          and(
            eq(chatMessage.conversationId, conversationId),
            isNull(chatMessage.threadRootId)
          )
        )
        .orderBy(asc(chatMessage.externalId))
        .limit(2)
    );
    const [first, second] = rows;
    if (first === undefined || second === undefined) {
      return yield* Effect.dieMessage("need two top-level messages");
    }
    return [first.id, second.id] as const;
  });

const row = (
  messageId: string,
  state: LaterState,
  source: SavedSource,
  remindAt: Date | null = null
) => ({ messageId, state, source, remindAt });

it.live(ChatApiHarness, 180_000)("slack saved import", (it) => {
  it.effect(
    "replaces Slack-owned items, keeps Avazal-only ones and rejects other accounts",
    () =>
      Effect.gen(function* () {
        const { call, conversationOf, memberId, workspaceId } =
          yield* connectSlack("chat-slack-saved");
        const general = conversationOf(SLACK.general);
        const [first, second] = yield* topLevelIn(general);
        const path = `/v1/chat/workspaces/${workspaceId}/slack-saved`;
        const put = (body: unknown) =>
          call(path, { method: "PUT", body: JSON.stringify(body) });
        const item = (
          messageId: string,
          state: string,
          remindAt: string | null = null
        ) => ({
          conversationId: SLACK.general,
          messageId,
          state,
          remindAt,
          savedAt: SAVED_AT,
        });

        const local = yield* call("/v1/chat/later", {
          method: "PUT",
          body: JSON.stringify({ conversationId: general, messageId: second }),
        });
        const snapshot = {
          memberId,
          items: [
            item(first, "in_progress", REMIND_AT),
            item(first, "in_progress", REMIND_AT),
            { ...item("1.000100", "completed"), conversationId: "C0UNKNOWN" },
          ],
        };
        const wrongUser = yield* put({ ...snapshot, memberId: "U0SOMEONE" });
        const imported = yield* put(snapshot);
        const repeat = yield* put(snapshot);
        const importedRows = yield* laterRows(general);
        const moved = yield* put({
          memberId,
          items: [item(first, "archived")],
        });
        const archived = yield* laterRows(general);
        const emptied = yield* put({ memberId, items: [] });
        const after = yield* laterRows(general);
        const listed = yield* call(
          `/v1/chat/later?${new URLSearchParams({ workspaceId, state: "in_progress" })}`
        );

        expect({
          local: local.status,
          wrongUser: [wrongUser.status, wrongUser.body._tag],
          imported: [imported.status, imported.body],
          repeat: repeat.body,
          importedRows,
          moved: moved.body,
          archived,
          emptied: emptied.body,
          after,
          listed: listed.body.items.map(
            (entry: { messageId: string; source: string }) => [
              entry.messageId,
              entry.source,
            ]
          ),
        }).toEqual({
          local: 200,
          wrongUser: [422, "ChatRejected"],
          imported: [200, { saved: 1, removed: 0, fetching: 0, skipped: 1 }],
          repeat: { saved: 1, removed: 0, fetching: 0, skipped: 1 },
          importedRows: [
            row(first, "in_progress", "slack", new Date(REMIND_AT)),
            row(second, "in_progress", "avazal"),
          ],
          moved: { saved: 1, removed: 0, fetching: 0, skipped: 0 },
          archived: [
            row(first, "archived", "slack"),
            row(second, "in_progress", "avazal"),
          ],
          emptied: { saved: 0, removed: 1, fetching: 0, skipped: 0 },
          after: [row(second, "in_progress", "avazal")],
          listed: [[second, "avazal"]],
        });
      }).pipe(Effect.scoped)
  );

  it.effect("a repeated snapshot rewrites no saved rows", () =>
    Effect.gen(function* () {
      const { call, conversationOf, memberId, workspaceId } =
        yield* connectSlack("chat-slack-saved-repeat");
      const general = conversationOf(SLACK.general);
      const [first] = yield* topLevelIn(general);
      const db = yield* Database;
      const put = (state: string) =>
        call(`/v1/chat/workspaces/${workspaceId}/slack-saved`, {
          method: "PUT",
          body: JSON.stringify({
            memberId,
            items: [
              {
                conversationId: SLACK.general,
                messageId: first,
                state,
                remindAt: REMIND_AT,
                savedAt: SAVED_AT,
              },
            ],
          }),
        });
      const version = Effect.promise(() =>
        db
          .select({ version: sql<string>`${chatLater}.xmin::text` })
          .from(chatLater)
          .where(eq(chatLater.conversationId, general))
      );

      yield* put("in_progress");
      const imported = yield* version;
      yield* put("in_progress");
      const repeated = yield* version;
      yield* put("archived");
      const archived = yield* version;

      expect({
        repeated,
        archivedChanged: archived[0]?.version !== imported[0]?.version,
      }).toEqual({
        repeated: imported,
        archivedChanged: true,
      });
    }).pipe(Effect.scoped)
  );

  it.effect("queues a fetch for a saved message Avazal hasn't stored", () =>
    Effect.gen(function* () {
      const { call, memberId, workspaceId } = yield* connectSlack(
        "chat-slack-saved-missing"
      );
      const imported = yield* call(
        `/v1/chat/workspaces/${workspaceId}/slack-saved`,
        {
          method: "PUT",
          body: JSON.stringify({
            memberId,
            items: [
              {
                conversationId: SLACK.general,
                messageId: "1700000000.999999",
                state: "in_progress",
                remindAt: null,
                savedAt: SAVED_AT,
              },
            ],
          }),
        }
      );
      expect([imported.status, imported.body]).toEqual([
        200,
        { saved: 1, removed: 0, fetching: 1, skipped: 0 },
      ]);
    }).pipe(Effect.scoped)
  );
});
