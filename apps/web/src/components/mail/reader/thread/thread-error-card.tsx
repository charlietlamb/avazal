import { Button } from "@avazal/ui/components/buttons/button";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { WarningCircleIcon } from "@phosphor-icons/react";
import { toAppError } from "@/errors/app-error";
import { ACTION_LABELS } from "@/errors/error-copy";
import { errorActionRun } from "@/errors/show-error-toast";
import { useMailActions } from "@/mail/threads/mail-actions";
import { gmailSearchUrl, threadErrorCopy } from "@/mail/threads/thread-error";

export function ThreadErrorCard({
  account,
  error,
  subject,
}: {
  readonly account: string | null;
  readonly error: unknown;
  readonly subject: string;
}) {
  const { retry } = useMailActions();
  const copy = threadErrorCopy(toAppError(error));
  return (
    <div
      className="flex flex-col items-start gap-3 rounded-md border-ring-line border-thin bg-fill-card p-3.5"
      data-design="error-card"
      role="alert"
    >
      <div className="flex items-center gap-2.5">
        <WarningCircleIcon className="size-3.75 shrink-0 text-icon" />
        <p className="font-medium text-ink text-label leading-4">
          {copy.title}
        </p>
      </div>
      <p className="pl-6.25 text-ink-muted text-label leading-5">
        {copy.description}
      </p>
      <div className="flex items-center gap-1 pl-6.25">
        <Button
          className="font-medium text-ink-body"
          onClick={errorActionRun(copy.action, retry)}
          size="mail"
          variant="line"
        >
          {ACTION_LABELS[copy.action]}
        </Button>
        <a
          className={cn(
            buttonVariants({ size: "mail", variant: "quiet" }),
            "px-2"
          )}
          href={gmailSearchUrl(account, subject)}
          rel="noopener noreferrer"
          target="_blank"
        >
          Open in Gmail
        </a>
      </div>
    </div>
  );
}
