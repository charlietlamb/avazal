import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import type { RunFailure, TriggerRun } from "@/ledger/api/contract/trigger";
import { Button } from "@/ledger/components/controls/button";
import {
  BUTTON_BASE,
  BUTTON_VARIANT,
} from "@/ledger/components/controls/button-styles";
import { SOURCE_KIND_LABEL } from "@/ledger/features/sources/source-kind-label";
import { PropertyRow } from "@/ledger/features/triggers/property-row";
import { useRetryRun } from "@/ledger/features/triggers/use-retry-run";
import { clockTime } from "@/ledger/lib/format-time";

const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "short" });

const sinceLabel = (iso: string) =>
  `Since ${weekday.format(new Date(iso))} at ${clockTime(iso)}`;

export function RunFailureDetails({
  run,
  failure,
}: {
  readonly failure: RunFailure;
  readonly run: TriggerRun;
}) {
  const retry = useRetryRun();
  return (
    <div className="flex flex-col pt-0.5 pr-2 pb-3.5 pl-22">
      <PropertyRow className="h-7" label="Reason" labelClassName="w-21">
        {failure.reason}
      </PropertyRow>
      <PropertyRow className="h-7" label="Waiting" labelClassName="w-21">
        {sinceLabel(failure.waitingSince)}
      </PropertyRow>
      <div className="mt-2.5 flex items-center gap-1.5">
        {failure.source ? (
          <Link
            className={cn(BUTTON_BASE, BUTTON_VARIANT.outline, "rounded-md")}
            to="/sources"
          >
            Reconnect {SOURCE_KIND_LABEL[failure.source]}
          </Link>
        ) : null}
        <Button
          className="rounded-md"
          disabled={retry.isPending}
          onClick={() => retry.mutate(run.id)}
          variant="ghost"
        >
          Retry
        </Button>
      </div>
    </div>
  );
}
