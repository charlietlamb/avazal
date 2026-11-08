import { WarningIcon } from "@phosphor-icons/react";
import type { SendIssue } from "@/mail/sending/send-check";

export function SendWarnings({
  issues,
}: {
  readonly issues: readonly SendIssue[];
}) {
  if (issues.length === 0) {
    return null;
  }
  return (
    <section
      aria-label="Before you send"
      className="flex flex-col rounded-lg border border-warning-border bg-warning-surface px-3 py-2.5"
    >
      <ul className="flex flex-col gap-1">
        {issues.map((issue) => (
          <li
            className="flex items-start gap-1.5 text-warning-ink text-xs leading-4"
            key={issue.id}
          >
            <WarningIcon
              aria-hidden="true"
              className="mt-px size-3.5 shrink-0"
            />
            {issue.message}
          </li>
        ))}
      </ul>
    </section>
  );
}
