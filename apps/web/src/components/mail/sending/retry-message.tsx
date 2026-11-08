import { InlineError } from "@/components/errors/inline-error";
import { useMailActions } from "@/mail/threads/mail-actions";

export function RetryMessage({
  error,
  subject,
}: {
  readonly error: unknown;
  readonly subject: string;
}) {
  const { retry } = useMailActions();
  return <InlineError error={error} onRetry={retry} subject={subject} />;
}
