import type { RunSource, RunView } from "@avazal/schema/agents/runs/run";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { useStore } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { failureMessage } from "@/agents/agent-failure";
import { startRun } from "@/agents/agents-api";
import { runKeys } from "@/agents/agents-queries";
import { useAgentPicker } from "@/agents/composer/use-composer-agent";
import { messageQuote } from "@/agents/message-quote";
import { runPrompt } from "@/agents/run-prompt";
import { INLINE_ERRORS } from "@/errors/error-policy";

export interface RunContext {
  readonly message: ChatMessage;
  readonly replyInThread: boolean;
  readonly source: RunSource;
}

const IGNORE = () => undefined;

export function useNewRun({
  context,
  onStarted,
}: {
  readonly context: RunContext | undefined;
  readonly onStarted: (run: RunView) => void;
}) {
  const queryClient = useQueryClient();
  const agent = useAgentPicker({ agentFirst: true, steering: undefined });
  const quote = context === undefined ? "" : messageQuote(context.message);
  const mutation = useMutation({
    mutationFn: startRun,
    meta: INLINE_ERRORS,
    onSuccess: (run) => {
      queryClient.invalidateQueries({ queryKey: runKeys.list() }).catch(IGNORE);
      onStarted(run);
    },
  });
  const form = useAppForm({
    defaultValues: {
      bound: context?.replyInThread ?? false,
      prompt: "",
    },
    onSubmit: ({ value }) => {
      const pick = agent.state.selected?.pick;
      const prompt = runPrompt(value.prompt, quote);
      if (pick === undefined || prompt === "") {
        return;
      }
      return mutation
        .mutateAsync({
          ...pick,
          prompt,
          source: context?.source ?? { _tag: "Direct" },
          bound: value.bound && context?.source._tag === "ChatThread",
        })
        .then(() => agent.started(pick), IGNORE);
    },
  });
  const submitting = useStore(form.store, (state) => state.isSubmitting);
  return {
    agent,
    failure: mutation.isError ? failureMessage(mutation.error) : null,
    form,
    quote,
    submit: () => {
      form.handleSubmit().catch(IGNORE);
    },
    submitting,
  };
}

export type NewRun = ReturnType<typeof useNewRun>;
