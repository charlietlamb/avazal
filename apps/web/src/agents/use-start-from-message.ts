import type { AgentPick, RunView } from "@avazal/schema/agents/runs/run";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
import { useQueryClient } from "@tanstack/react-query";
import { failureMessage } from "@/agents/agent-failure";
import { runKeys } from "@/agents/agents-queries";
import { recordStart } from "@/agents/run-starts";
import { useMessageSource } from "@/agents/use-message-source";
import { useChatWrite } from "@/chat/composer/sending/chat-write";

const withRun = (runs: readonly RunView[] | undefined, run: RunView) =>
  runs === undefined
    ? [run]
    : [run, ...runs.filter((existing) => existing.id !== run.id)];

export function useStartFromMessage() {
  const { backend } = useChatWrite();
  const queryClient = useQueryClient();
  const sourceOf = useMessageSource();
  const start = (pick: AgentPick, message: ChatMessage, since = new Date()) => {
    recordStart(message.id, { _tag: "Starting", pick, since });
    backend
      .startRun({
        ...pick,
        prompt: plainText(message.content).trim(),
        source: sourceOf(message),
        bound: true,
      })
      .then(
        (run) => {
          queryClient.setQueryData<readonly RunView[]>(runKeys.list(), (runs) =>
            withRun(runs, run)
          );
          recordStart(message.id, null);
        },
        (error: unknown) =>
          recordStart(message.id, {
            _tag: "Failed",
            reason: failureMessage(error),
            retry: () => start(pick, message),
          })
      );
  };
  return start;
}
