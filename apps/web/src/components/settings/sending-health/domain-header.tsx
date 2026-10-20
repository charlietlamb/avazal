import type { DomainHealth } from "@avazal/schema/deliverability";
import { Button } from "@avazal/ui/components/button";
import { useShortAge } from "@avazal/ui/hooks/use-relative-time";
import { ArrowClockwiseIcon } from "@phosphor-icons/react";
import { HealthStatePill } from "@/components/settings/sending-health/health-state-pill";
import { checkedLabel, domainSummary } from "@/settings/health-view";

export function DomainHeader({
  checking,
  failed,
  health,
  onRecheck,
}: {
  readonly checking: boolean;
  readonly failed: boolean;
  readonly health: DomainHealth;
  readonly onRecheck: () => void;
}) {
  const age = useShortAge(health.checkedAt);
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex items-center gap-2.5">
          <h2 className="truncate font-semibold text-[15px] text-ink leading-5 tracking-[-0.01em]">
            {health.domain}
          </h2>
          <HealthStatePill state={health.state} />
        </div>
        <p className="text-ink-faint text-xs leading-4">
          {domainSummary(health)}
          {age ? ` ${checkedLabel(age)}` : null}
        </p>
        {failed ? (
          <p className="text-destructive text-xs leading-4" role="alert">
            Couldn't check again. Try in a minute.
          </p>
        ) : null}
      </div>
      {health.state === "not_applicable" ? null : (
        <Button
          disabled={checking}
          onClick={onRecheck}
          size="mail"
          variant="line"
        >
          <ArrowClockwiseIcon className="size-3.5 text-icon" />
          {checking ? "Checking…" : "Check again"}
        </Button>
      )}
    </header>
  );
}
