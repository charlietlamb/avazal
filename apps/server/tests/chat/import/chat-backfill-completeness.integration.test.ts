import { expect } from "bun:test";
import { ChatSync } from "@avazal/chat-sync/services/chat-sync";
import { Database } from "@avazal/db/client";
import { chatMessage } from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { ChatApiHarness } from "../chat-read-harness";
import { connectSlack, SLACK } from "../chat-write-harness";

const MESSAGES = 250;

const storedExternalIds = (conversationId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const rows = yield* Effect.promise(() =>
      db
        .select({ externalId: chatMessage.externalId })
        .from(chatMessage)
        .where(eq(chatMessage.conversationId, conversationId))
    );
    return new Set(rows.map((row) => row.externalId));
  });

it.live(ChatApiHarness, 180_000)("backfill completeness", (it) => {
  it.effect(
    "backfills every message across pages, nothing missed, deduplicated",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const sync = yield* ChatSync;
        const { conversationOf, workspaceId } =
          yield* connectSlack("chat-complete");
        const general = conversationOf(SLACK.general);

        const posted: string[] = [];
        for (let i = 0; i < MESSAGES; i++) {
          const author = i % 2 === 0 ? SLACK.alice : SLACK.bob;
          const sent = yield* fake.post({
            channel: SLACK.general,
            user: author,
            text: `backfill message ${i}`,
          });
          posted.push(sent.ts);
        }

        const historyStep = sync.handle({
          _tag: "ChatHistoryStep",
          workspaceId: workspaceId as ChatWorkspaceId,
          conversationId: general as ConversationId,
        });

        let previous = -1;
        for (let step = 0; step < 80; step++) {
          yield* historyStep;
          const current = (yield* storedExternalIds(general)).size;
          if (current === previous) {
            break;
          }
          previous = current;
        }

        const stored = yield* storedExternalIds(general);
        const missing = posted.filter((ts) => !stored.has(ts));
        const before = stored.size;

        yield* historyStep;
        const after = (yield* storedExternalIds(general)).size;

        expect({
          missing: missing.length,
          importedAtLeast: before >= MESSAGES,
          idempotent: after === before,
        }).toEqual({ missing: 0, importedAtLeast: true, idempotent: true });
      }).pipe(Effect.scoped)
  );
});
