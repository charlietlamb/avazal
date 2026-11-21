import type { ConversationId } from "@avazal/schema/chat/ids";
import type { WorkItemId } from "@avazal/schema/tasks/work";
import type { WorkDevelopment } from "@avazal/schema/tasks/work-development";
import { Button } from "@avazal/ui/components/buttons/button";
import { useMutation } from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";
import {
  decideWorkDevelopmentSuggestion,
  suggestWorkDevelopment,
} from "@/tasks/api/work-development";

export function TaskDevelopmentSuggestion({
  id,
  conversationId,
  onConfirm,
  disabled,
}: {
  readonly id: WorkItemId;
  readonly conversationId: ConversationId;
  readonly onConfirm: (development: WorkDevelopment) => void;
  readonly disabled: boolean;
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
  const proposal = suggest.data;
  const busy = disabled || suggest.isPending || decision.isPending;
  if (proposal) {
    return (
      <fieldset
        aria-label="Suggested pull request"
        className="flex flex-col gap-1 py-1"
      >
        <p className="text-ink-muted text-xs">
          Jev matched{" "}
          <a
            className="text-ink-body hover:underline"
            href={proposal.pull.url}
            rel="noreferrer"
            target="_blank"
          >
            {proposal.repository} #{proposal.pull.number}
          </a>{" "}
          from an agent run to this todo.
        </p>
        <div className="flex items-center gap-2">
          <Button
            disabled={busy}
            onClick={() => decision.mutate({ id: proposal.id, accept: true })}
            size="mail"
            variant="line"
          >
            Link suggested PR
          </Button>
          <Button
            disabled={busy}
            onClick={() => decision.mutate({ id: proposal.id, accept: false })}
            size="mail"
            variant="quiet"
          >
            Dismiss
          </Button>
        </div>
        {decision.isError && (
          <p className="text-ink-muted text-xs" role="alert">
            This suggestion can’t be applied. You can still link a branch or
            pull request.
          </p>
        )}
      </fieldset>
    );
  }
  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        disabled={busy}
        onClick={() => suggest.mutate()}
        size="mail"
        variant="quiet"
      >
        {suggest.isPending
          ? "Looking for a pull request…"
          : "Suggest a pull request"}
      </Button>
      {suggest.isError || suggest.data === null ? (
        <p aria-live="polite" className="text-ink-muted text-xs">
          No verified suggestion available. You can still link a branch or pull
          request.
        </p>
      ) : null}
    </div>
  );
}
