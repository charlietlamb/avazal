import { SparkleIcon } from "@phosphor-icons/react";
import { QuietButton } from "@/components/mail/list/quiet-button";

export function DraftRetryActions({
  note,
  onRetry,
}: {
  readonly note: string;
  readonly onRetry: () => void;
}) {
  return (
    <>
      <span className="min-w-0 shrink-0 truncate text-ink-muted text-xs leading-4">
        {note}
      </span>
      <QuietButton onClick={onRetry} size="compact-sm">
        <SparkleIcon aria-hidden className="size-2.75" weight="fill" />
        Try again
      </QuietButton>
    </>
  );
}
