import { expect, test } from "bun:test";
import type { ChatJob } from "@avazal/chat/domain/jobs";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { Duration } from "effect";
import {
  deduplicationKey,
  REPLIES_DEDUPE_WINDOW,
  stamped,
} from "../src/services/chat-jobs";

const workspaceId = ChatWorkspaceId.make("chws_autumn");
const windowMs = Duration.toMillis(REPLIES_DEDUPE_WINDOW);
const start = windowMs * 1000;

const replies = (rootId: string): ChatJob => ({
  _tag: "ChatFetchReplies",
  workspaceId,
  conversationId: ExternalId.make("C0GENERAL"),
  rootId: ExternalId.make(rootId),
});

test("thread replies to one root share a dedupe id within the window", () => {
  expect(deduplicationKey(replies("1.0"), start)).toBe(
    deduplicationKey(replies("1.0"), start + windowMs - 1)
  );
  expect(deduplicationKey(replies("1.0"), start)).not.toBe(
    deduplicationKey(replies("2.0"), start)
  );
  expect(deduplicationKey(replies("1.0"), start)).not.toBe(
    deduplicationKey(replies("1.0"), start + windowMs)
  );
});

test("an ingest dedupes on its delivery, not on its sealed payload or time", () => {
  const ingest = (sealedPayload: string): ChatJob => ({
    _tag: "ChatIngest",
    workspaceId,
    provider: "slack",
    deliveryId: "Ev0RETRY",
    sealedPayload,
  });
  const first = stamped(ingest("first-seal"), start);
  expect(first._tag === "ChatIngest" && first.queuedAt).toBe(start);
  expect(stamped(first, start + 60_000)).toEqual(first);
  expect(deduplicationKey(first, start)).toBe(
    deduplicationKey(
      stamped(ingest("second-seal"), start + 60_000),
      start + 60_000
    )
  );
});

test("history jobs are stamped once with their first enqueue time", () => {
  const reconcile: ChatJob = {
    _tag: "ChatReconcile",
    workspaceId,
    conversationId: ConversationId.make("chcv_general"),
  };
  const first = stamped(reconcile, 1000);
  expect(first).toEqual({ ...reconcile, queuedAt: 1000 });
  expect(stamped(first, 5000)).toEqual(first);
  const sweep: ChatJob = { _tag: "ChatSweep" };
  expect(stamped(sweep, 1000)).toEqual(sweep);
});
