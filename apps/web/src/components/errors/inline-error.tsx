import { Notice } from "@avazal/ui/components/notice/notice";
import type { ReactNode } from "react";
import { toAppError } from "@/errors/app-error";
import { ACTION_LABELS, inlineErrorCopy } from "@/errors/error-copy";
import { errorActionRun } from "@/errors/show-error-toast";

export function InlineError({
  children,
  className,
  error,
  onRetry,
  subject,
}: {
  readonly children?: ReactNode;
  readonly className?: string;
  readonly error: unknown;
  readonly onRetry: () => void;
  readonly subject: string;
}) {
  const { action, title } = inlineErrorCopy(toAppError(error));
  return (
    <Notice className={className} variant="failure">
      <Notice.Icon />
      <Notice.Body>
        <Notice.Title>Couldn't load {subject}</Notice.Title>
        <Notice.Text>
          {title}. {children}
        </Notice.Text>
      </Notice.Body>
      <Notice.Action onClick={errorActionRun(action, onRetry)}>
        {ACTION_LABELS[action]}
      </Notice.Action>
    </Notice>
  );
}
