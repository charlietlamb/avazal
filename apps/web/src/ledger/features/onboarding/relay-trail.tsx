import { cn } from "@avazal/ui/lib/utils";
import { Fragment } from "react";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { DoneBadge } from "@/ledger/features/onboarding/done-check";
import {
  isConnected,
  type RelayStep,
} from "@/ledger/features/onboarding/relay-store";
import { SOURCE_KIND_LABEL } from "@/ledger/features/sources/source-kind-label";

export function RelayTrail({
  steps,
  current,
}: {
  readonly steps: readonly RelayStep[];
  readonly current?: RelayStep;
}) {
  return (
    <ol className="flex items-center gap-2.5">
      {steps.map((step, index) => (
        <Fragment key={step.kind}>
          {index > 0 ? (
            <li aria-hidden className="h-px w-4 shrink-0 bg-border" />
          ) : null}
          <li
            aria-label={SOURCE_KIND_LABEL[step.kind]}
            className={cn(
              "relative flex size-4 shrink-0 items-center justify-center",
              step !== current &&
                !isConnected(step.outcome) &&
                step.outcome !== "approval" &&
                "opacity-30"
            )}
          >
            <SourceIcon
              kind={step.kind}
              size={step.kind === "linear" ? 15 : 16}
            />
            {isConnected(step.outcome) ? <DoneBadge /> : null}
          </li>
        </Fragment>
      ))}
    </ol>
  );
}
