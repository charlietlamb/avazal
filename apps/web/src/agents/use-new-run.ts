import type { RunSource, RunView } from "@avazal/schema/agents/runs/run";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { useStore } from "@tanstack/react-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { failureMessage } from "@/agents/agent-failure";
import { startRun } from "@/agents/agents-api";
import { runKeys } from "@/agents/agents-queries";
import { useAgentPicker } from "@/agents/composer/use-composer-agent";
import { threadQuote } from "@/agents/message-quote";
import { runPrompt } from "@/agents/run-prompt";
import { repliesQuery } from "@/chat/data/chat-queries";
import { speakerOf } from "@/chat/directory/chat-directory";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { INLINE_ERRORS } from "@/errors/error-policy";

export interface RunContext {
  readonly message: ChatMessage;
  readonly replyInThread: boolean;
  readonly source: RunSource;
}

const IGNORE = () => undefined;

function useContextQuote(context: RunContext | undefined) {
  const { members, workspaceId } = useChatDirectory();
  const rootId = context?.message.thread?.rootId ?? null;
  const thread = useQuery(
    repliesQuery(
      workspaceId,
      rootId === null ? null : (context?.message.conversationId ?? null),
      rootId
    )
  );
  if (context === undefined) {
    return { loading: false, quote: "" };
  }
  const messages = thread.isSuccess
    ? [thread.data.root, ...thread.data.replies]
    : [context.message];
  return {
    loading: rootId !== null && thread.isPending,
    quote: threadQuote(
      messages,
      (message) => speakerOf(message.author, members).name
    ),
  };
}

export function useNewRun({
  context,
  onStarted,
}: {
  readonly context: RunContext | undefined;
  readonly onStarted: (run: RunView) => void;
}) {
  const queryClient = useQueryClient();
  const agent = useAgentPicker({ agentFirst: true, steering: undefined });
  const { loading, quote } = useContextQuote(context);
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
      if (pick === undefined || prompt === "" || loading) {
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
    submitting: submitting || loading,
  };
}

export type NewRun = ReturnType<typeof useNewRun>;
