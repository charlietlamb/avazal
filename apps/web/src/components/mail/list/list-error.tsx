import { ArrowClockwiseIcon, CloudSlashIcon } from "@phosphor-icons/react";
import { PaneState } from "@/components/mail/list/pane-state";
import { QuietButton } from "@/components/mail/list/quiet-button";
import { toAppError } from "@/errors/app-error";
import { ACTION_LABELS, inlineErrorCopy } from "@/errors/error-copy";
import { errorActionRun } from "@/errors/show-error-toast";
import { useMailActions } from "@/mail/threads/mail-actions";

export function ListError({
  error,
  subject,
}: {
  readonly error: unknown;
  readonly subject: string;
}) {
  const { retry } = useMailActions();
  const { action, title } = inlineErrorCopy(toAppError(error));
  return (
    <PaneState
      icon={CloudSlashIcon}
      line={`${title}.`}
      title={`Couldn't load ${subject}`}
    >
      <QuietButton onClick={errorActionRun(action, retry)}>
        {action === "retry" ? (
          <ArrowClockwiseIcon aria-hidden className="size-3" weight="bold" />
        ) : null}
        {ACTION_LABELS[action]}
      </QuietButton>
    </PaneState>
  );
}
