import type { AgentPick, RunView } from "@avazal/schema/agents/runs/run";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
import { useQueryClient } from "@tanstack/react-query";
import { failureMessage } from "@/agents/agent-failure";
import { runKeys } from "@/agents/agents-queries";
import { useMessageSource } from "@/agents/use-message-source";
import { useChatWrite } from "@/chat/composer/sending/chat-write";
import { showChatFailure } from "@/components/chat/feedback/chat-toasts";

const withRun = (runs: readonly RunView[] | undefined, run: RunView) =>
  runs === undefined
    ? [run]
    : [run, ...runs.filter((existing) => existing.id !== run.id)];

export function useStartFromMessage() {
  const { backend } = useChatWrite();
  const queryClient = useQueryClient();
  const sourceOf = useMessageSource();
  const start = (pick: AgentPick, message: ChatMessage) => {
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
        },
        (error: unknown) =>
          showChatFailure(
            `run-start:${message.id}`,
            "Couldn't start the agent",
            failureMessage(error),
            () => start(pick, message)
          )
      );
  };
  return start;
}
