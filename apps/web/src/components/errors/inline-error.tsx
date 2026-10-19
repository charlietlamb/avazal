import { cn } from "@avazal/ui/lib/utils";
import { toAppError } from "@/errors/app-error";
import { ACTION_LABELS, inlineErrorCopy } from "@/errors/error-copy";
import { errorActionRun } from "@/errors/show-error-toast";

export function InlineError({
  className,
  error,
  onRetry,
  subject,
}: {
  readonly className?: string;
  readonly error: unknown;
  readonly onRetry: () => void;
  readonly subject: string;
}) {
  const { action, title } = inlineErrorCopy(toAppError(error));
  return (
    <p
      className={cn("text-[13px] text-ink-faint leading-[18px]", className)}
      role="alert"
    >
      Couldn't load {subject}. {title}.{" "}
      <button
        className="text-ink-secondary underline-offset-2 hover:underline"
        onClick={errorActionRun(action, onRetry)}
        type="button"
      >
        {ACTION_LABELS[action]}
      </button>
    </p>
  );
}
