import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { chatAccount, chatScheduledMetadata } from "@avazal/db/schema";
import type {
  ScheduledMessage,
  ScheduleMessageRequest,
} from "@avazal/schema/chat/api/write";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { ChatLookups } from "../../src/repositories/chat-lookups";
import { viewerOf } from "../../src/repositories/db/viewer";
import {
  ChatScheduledMetadata,
  ChatScheduledMetadataLive,
} from "../../src/repositories/messages/chat-scheduled-metadata";
import {
  ChatTestLive,
  conversation,
  joined,
  setUpWorkspace,
  x,
} from "../chat-fixtures";

const live = ChatScheduledMetadataLive.pipe(Layer.provideMerge(ChatTestLive));
it.effect(
  "schedule metadata is encrypted, account-bound, matched to live schedules and removed with account",
  () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const metadata = yield* ChatScheduledMetadata;
      const lookups = yield* ChatLookups;
      const first = yield* setUpWorkspace("scheduled-one");
      const second = yield* setUpWorkspace("scheduled-two");
      const external = x("C1");
      yield* first.apply([conversation(external), joined(external)]);
      yield* second.apply([conversation(external), joined(external)]);
      const ids = yield* lookups.conversationIds(first.accountId, [external]);
      const conversationId = ids.get(external);
      if (!conversationId) {
        return yield* Effect.dieMessage("Missing test conversation");
      }
      const viewer = yield* Effect.promise(() =>
        viewerOf(db, first.owner, conversationId)
      );
      if (!viewer) {
        return yield* Effect.dieMessage("Missing test viewer");
      }
      const content = {
        blocks: [
          {
            _tag: "Section" as const,
            inlines: [
              { _tag: "Text" as const, text: "schedule-secret-canary" },
            ],
          },
        ],
      };
      const request: ScheduleMessageRequest = {
        content,
        threadRootId: x("123.45"),
        broadcast: true,
        fileIds: [x("F1")],
        sendAt: new Date("2030-01-01T00:00:00Z"),
      };
      const message: ScheduledMessage = {
        id: x("Q1"),
        conversationId,
        sendAt: request.sendAt,
        content: { blocks: [] },
        threadRootId: null,
      };
      yield* metadata.save(viewer, message, request);
      const rows = yield* Effect.promise(() =>
        db.select().from(chatScheduledMetadata)
      );
      expect(rows).toHaveLength(1);
      expect(
        Buffer.from(rows[0]?.request ?? []).includes(
          Buffer.from("schedule-secret-canary")
        )
      ).toBe(false);
      expect((yield* metadata.merge(viewer, [message]))[0]).toEqual({
        ...message,
        content,
        threadRootId: request.threadRootId ?? null,
      });
      expect(
        yield* metadata.merge({ ...viewer, accountId: second.accountId }, [
          message,
        ])
      ).toEqual([message]);
      const changed = { ...message, sendAt: new Date("2030-01-02T00:00:00Z") };
      expect(yield* metadata.merge(viewer, [changed])).toEqual([changed]);
      expect(yield* metadata.merge(viewer, [])).toEqual([]);
      const snapshot = yield* metadata.snapshot(viewer);
      yield* metadata.save(viewer, { ...message, id: x("QNEW") }, request);
      yield* metadata.prune(
        { ...viewer, accountId: second.accountId },
        snapshot,
        []
      );
      expect((yield* metadata.snapshot(viewer)).length).toBe(2);
      yield* metadata.prune(viewer, snapshot, []);
      expect(yield* metadata.snapshot(viewer)).toEqual(["QNEW"]);
      yield* metadata.remove(viewer, conversationId, x("QNEW"));
      yield* metadata.remove(viewer, conversationId, message.id);
      expect(yield* metadata.merge(viewer, [message])).toEqual([message]);
      yield* metadata.save(viewer, message, request);
      yield* Effect.promise(() =>
        db.delete(chatAccount).where(eq(chatAccount.id, first.accountId))
      );
      expect(
        yield* Effect.promise(() => db.select().from(chatScheduledMetadata))
      ).toEqual([]);
    }).pipe(Effect.provide(live))
);
