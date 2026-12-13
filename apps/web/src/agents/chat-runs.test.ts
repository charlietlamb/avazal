import { expect, test } from "bun:test";
import type { RunView } from "@avazal/schema/agents/runs/run";
import { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { chatRuns } from "@/agents/chat-runs";
import { STREAM_RUN } from "@/components/dev/agents/agent-fixtures";

const conversationId = ConversationId.make("chcv_test");
const threadRootId = ExternalId.make("100.1");
const messageId = ExternalId.make("100.2");
const source = {
  _tag: "ChatThread",
  conversationId,
  threadRootId,
  messageId,
  label: "#general",
} as const;

const run: RunView = { ...STREAM_RUN.view, source, state: "working" };

test("keeps the newest live run per thread and preserves message order", () => {
  const latest = { ...run, createdAt: new Date(run.createdAt.getTime() + 1) };
  const trigger = { ...run, triggerId: TriggerId.make("trg_test") };
  const done: RunView = { ...latest, state: "done", replyId: "100.3" };
  const runs = [trigger, latest, run, done, STREAM_RUN.view];
  const index = chatRuns(runs);
  const group = index.get(conversationId);
  expect(group?.live.get(threadRootId)).toBe(latest);
  expect(group?.messages.get(messageId)).toEqual([latest, run, done]);
  expect(group?.triggers.get(messageId)).toEqual([trigger]);
  expect(group?.replies).toEqual(new Set(["100.3"]));
  expect(chatRuns(runs)).toBe(index);
  expect(chatRuns([done]).get(conversationId)?.live.size).toBe(0);
});

test("identical Slack timestamps in different channels stay separate", () => {
  const other = ConversationId.make("chcv_other");
  const second = { ...run, source: { ...source, conversationId: other } };
  const index = chatRuns([run, second]);
  expect(index.get(conversationId)?.messages.get(messageId)).toEqual([run]);
  expect(index.get(other)?.live.get(threadRootId)).toBe(second);
});
