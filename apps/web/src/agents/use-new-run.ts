import type { RunImage } from "@avazal/schema/agents/runs/image";
import { MAX_RUN_IMAGES, type RunView } from "@avazal/schema/agents/runs/run";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { useStore } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { failureMessage } from "@/agents/agent-failure";
import { startRun } from "@/agents/agents-api";
import { runKeys } from "@/agents/agents-queries";
import { useAgentPicker } from "@/agents/composer/use-composer-agent";
import { mentionContext } from "@/agents/mention-context";
import { runImageOf } from "@/agents/run-image";
import { runPrompt } from "@/agents/run-prompt";
import { useRunCaptains } from "@/agents/use-run-captains";
import { type RunContext, useRunContext } from "@/agents/use-run-context";
import { INLINE_ERRORS } from "@/errors/error-policy";
import type { PickedObject } from "@/objects/object-picker";

interface RunImageAttachment {
  readonly id: string;
  readonly image: RunImage;
}

const IGNORE = () => undefined;
const NO_IMAGES: readonly RunImageAttachment[] = [];
const NO_MENTIONS: readonly PickedObject[] = [];

const initialValues = (bound: boolean, prompt: string) => ({
  bound,
  captainId: null as string | null,
  images: NO_IMAGES,
  mentions: NO_MENTIONS,
  prompt,
});

export interface NewRunDraft {
  values?: ReturnType<typeof initialValues>;
}

export function useNewRun({
  context,
  draft,
  onStarted,
  initialPrompt = "",
}: {
  readonly context: RunContext | undefined;
  readonly draft?: NewRunDraft;
  readonly onStarted: (run: RunView) => void;
  readonly initialPrompt?: string;
}) {
  const queryClient = useQueryClient();
  const agent = useAgentPicker({ agentFirst: true, steering: undefined });
  const captains = useRunCaptains(agent.state.selected);
  const thread = useRunContext(context);
  const mutation = useMutation({
    mutationFn: startRun,
    meta: INLINE_ERRORS,
    onSuccess: (run) => {
      queryClient.invalidateQueries({ queryKey: runKeys.list() }).catch(IGNORE);
      onStarted(run);
    },
  });
  const form = useAppForm({
    defaultValues:
      draft?.values ??
      initialValues(context?.replyInThread ?? false, initialPrompt),
    listeners: {
      onChange: ({ formApi }) => {
        if (draft !== undefined) {
          draft.values = formApi.state.values;
        }
      },
    },
    onSubmit: async ({ value }) => {
      const pick = agent.state.selected?.pick;
      if (
        pick === undefined ||
        agent.state.notice?._tag === "Browser" ||
        runPrompt(value.prompt, thread.quote) === "" ||
        thread.loading
      ) {
        return;
      }
      const mentioned = await mentionContext(
        queryClient,
        value.prompt,
        value.mentions
      );
      const prompt = runPrompt(
        value.prompt,
        [thread.quote, mentioned].filter(Boolean).join("\n\n")
      );
      return mutation
        .mutateAsync({
          ...pick,
          captainId: captains.list.find(({ id }) => id === value.captainId)?.id,
          prompt,
          images: [
            ...value.images.map(({ image }) => image),
            ...thread.images,
          ].slice(0, MAX_RUN_IMAGES),
          source: context?.source ?? { _tag: "Direct" },
          bound: value.bound && context?.source._tag === "ChatThread",
        })
        .then(() => agent.started(pick), IGNORE);
    },
  });
  const submitting = useStore(form.store, (state) => state.isSubmitting);
  const attach = (files: readonly File[]) => {
    Promise.all(files.map((file) => runImageOf(file, file.name))).then(
      (added) => {
        const attachments = added.flatMap((image) =>
          image === null ? [] : [{ id: crypto.randomUUID(), image }]
        );
        form.setFieldValue("images", (images) =>
          [...images, ...attachments].slice(0, MAX_RUN_IMAGES)
        );
      }
    );
  };
  return {
    agent,
    attach,
    captains,
    failure: mutation.isError ? failureMessage(mutation.error) : null,
    form,
    quote: thread.quote,
    submit: () => {
      form.handleSubmit().catch(IGNORE);
    },
    submitting: submitting || thread.loading,
  };
}

export type NewRun = ReturnType<typeof useNewRun>;
