import type { ConversationId } from "@avazal/schema/chat/ids";
import type { WorkItemId } from "@avazal/schema/tasks/work";
import type { WorkDevelopment } from "@avazal/schema/tasks/work-development";
import { SparkleIcon } from "@phosphor-icons/react";
import { useMutation } from "@tanstack/react-query";
import {
  PANE_ACTION,
  PANE_NOTE,
} from "@/components/tasks/pane/pane-section";
import { INLINE_ERRORS } from "@/errors/error-policy";
import {
  decideWorkDevelopmentSuggestion,
  suggestWorkDevelopment,
} from "@/tasks/api/work-development";

export function useDevelopmentSuggestion({
  conversationId,
  id,
  onConfirm,
}: {
  readonly conversationId: ConversationId;
  readonly id: WorkItemId;
  readonly onConfirm: (development: WorkDevelopment) => void;
}) {
  const suggest = useMutation({
    mutationFn: () => suggestWorkDevelopment(id, conversationId),
    meta: INLINE_ERRORS,
  });
  const decision = useMutation({
    mutationFn: ({
      id: suggestionId,
      accept,
    }: {
      readonly id: string;
      readonly accept: boolean;
    }) =>
      decideWorkDevelopmentSuggestion(id, conversationId, suggestionId, accept),
    onSuccess: (development) => {
      suggest.reset();
      if (development) {
        onConfirm(development);
      }
    },
    meta: INLINE_ERRORS,
  });
  return {
    busy: suggest.isPending || decision.isPending,
    decision,
    suggest,
  };
}

export type DevelopmentSuggestion = ReturnType<typeof useDevelopmentSuggestion>;

export function SuggestionRow({
  disabled,
  suggestion: { busy, decision, suggest },
}: {
  readonly disabled: boolean;
  readonly suggestion: DevelopmentSuggestion;
}) {
  const proposal = suggest.data;
  if (proposal) {
    return (
      <fieldset
        aria-label="Suggested pull request"
        className="flex min-h-8 items-center gap-2 text-label"
      >
        <SparkleIcon aria-hidden className="size-3.5 shrink-0 text-ink-muted" />
        <p className="min-w-0 flex-1 truncate text-ink-muted">
          Jev matched{" "}
          <a
            className="text-ink-body hover:underline"
            href={proposal.pull.url}
            rel="noreferrer"
            target="_blank"
          >
            {proposal.repository} #{proposal.pull.number}
          </a>
        </p>
        <button
          className={PANE_ACTION}
          disabled={disabled || busy}
          onClick={() => decision.mutate({ id: proposal.id, accept: true })}
          type="button"
        >
          Link
        </button>
        <button
          className={PANE_ACTION}
          disabled={disabled || busy}
          onClick={() => decision.mutate({ id: proposal.id, accept: false })}
          type="button"
        >
          Dismiss
        </button>
      </fieldset>
    );
  }
  if (decision.isError) {
    return (
      <p className={PANE_NOTE} role="alert">
        This suggestion can’t be applied. You can still link a branch or pull
        request.
      </p>
    );
  }
  if (suggest.isError || suggest.data === null) {
    return (
      <p aria-live="polite" className={PANE_NOTE}>
        No verified suggestion available. You can still link a branch or pull
        request.
      </p>
    );
  }
  return null;
}
