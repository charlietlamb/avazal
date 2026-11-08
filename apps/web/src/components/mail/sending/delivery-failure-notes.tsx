import type { DeliveryFailureView } from "@avazal/schema/mail/sending/deliverability";
import { WarningCircleIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { failureLine } from "@/mail/sending/delivery-failure-copy";

export function DeliveryFailureNotes({
  failures,
}: {
  readonly failures: readonly DeliveryFailureView[];
}) {
  if (failures.length === 0) {
    return null;
  }
  return (
    <ul aria-label="Delivery problems" className="flex flex-col gap-1">
      {failures.map((failure) => (
        <li
          className="flex items-start gap-1.5 text-ink-muted text-xs leading-4"
          key={`${failure.recipient}-${failure.statusCode}`}
        >
          <WarningCircleIcon
            aria-hidden="true"
            className="mt-px size-3.5 shrink-0 text-destructive"
          />
          <span>
            {failureLine(failure)}{" "}
            <Link
              className="text-ink-secondary underline decoration-border underline-offset-2 hover:text-ink"
              to="/settings/sending-health"
            >
              Sending health
            </Link>
          </span>
        </li>
      ))}
    </ul>
  );
}
