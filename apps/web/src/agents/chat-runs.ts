import { isFinal } from "@avazal/harnesses/schema/run-state";
import type { RunView } from "@avazal/schema/agents/runs/run";
import type { ConversationId } from "@avazal/schema/chat/ids";

const conversationRuns = () => ({
  live: new Map<string, RunView>(),
  replies: new Set<string>(),
  messages: new Map<string, RunView[]>(),
  triggers: new Map<string, RunView[]>(),
});

type ChatRuns = Map<ConversationId, ReturnType<typeof conversationRuns>>;
const indexes = new WeakMap<readonly RunView[], ChatRuns>();

const addMessageRun = (
  group: ReturnType<typeof conversationRuns>,
  messageId: string,
  run: RunView
) => {
  const byMessage =
    run.triggerId === undefined ? group.messages : group.triggers;
  const existing = byMessage.get(messageId);
  if (existing) {
    existing.push(run);
  } else {
    byMessage.set(messageId, [run]);
  }
};

export const chatRuns = (runs: readonly RunView[]) => {
  const cached = indexes.get(runs);
  if (cached) {
    return cached;
  }
  const index: ChatRuns = new Map();
  for (const run of runs) {
    const { source, replyId } = run;
    if (source._tag !== "ChatThread") {
      continue;
    }
    const { conversationId, messageId, threadRootId } = source;
    let group = index.get(conversationId);
    if (!group) {
      group = conversationRuns();
      index.set(conversationId, group);
    }
    if (replyId !== null) {
      group.replies.add(replyId);
    }
    if (!isFinal(run.state)) {
      const latest = group.live.get(threadRootId);
      if (!latest || run.createdAt > latest.createdAt) {
        group.live.set(threadRootId, run);
      }
    }
    if (messageId !== undefined) {
      addMessageRun(group, messageId, run);
    }
  }
  indexes.set(runs, index);
  return index;
};
