import type { SendWarning } from "@avazal/schema/deliverability";
import { WarningIcon } from "@phosphor-icons/react";

export function SendWarnings({
  warnings,
}: {
  readonly warnings: readonly SendWarning[];
}) {
  if (warnings.length === 0) {
    return null;
  }
  return (
    <section
      aria-label="Before you send"
      className="flex flex-col gap-1.5 rounded-lg border border-warning-border bg-warning-surface px-3 py-2.5"
    >
      <ul className="flex flex-col gap-1">
        {warnings.map((warning) => (
          <li
            className="flex items-start gap-1.5 text-warning-ink text-xs leading-4"
            key={warning.id}
          >
            <WarningIcon
              aria-hidden="true"
              className="mt-px size-3.5 shrink-0"
            />
            {warning.message}
          </li>
        ))}
      </ul>
      <p className="text-warning-ink text-xs leading-4 opacity-80">
        Send again to send it as it is.
      </p>
    </section>
  );
}
