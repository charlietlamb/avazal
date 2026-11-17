import type { RunSelection as AgentPick } from "@avazal/schema/agents/run-selection";
import {
  messageQuote,
  withoutImages,
} from "@avazal/schema/agents/runs/message-quote";
import { MAX_RUN_IMAGES, type RunView } from "@avazal/schema/agents/runs/run";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { useQueryClient } from "@tanstack/react-query";
import { failureMessage } from "@/agents/agent-failure";
import { runKeys } from "@/agents/agents-queries";
import { recordStart } from "@/agents/run-starts";
import { useChatImages } from "@/agents/use-chat-images";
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
  const imagesOf = useChatImages();
  const start = (pick: AgentPick, message: ChatMessage, since = new Date()) => {
    recordStart(message.id, { _tag: "Starting", pick, since });
    imagesOf(message.files)
      .then((images) =>
        backend.startRun({
          ...pick,
          prompt:
            (images.length > 0 && messageQuote(withoutImages(message))) ||
            messageQuote(message),
          images: images.slice(0, MAX_RUN_IMAGES),
          source: sourceOf(message),
          bound: true,
        })
      )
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
