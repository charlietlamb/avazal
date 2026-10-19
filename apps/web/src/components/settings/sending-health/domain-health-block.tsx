import type { DomainHealth } from "@avazal/schema/deliverability";
import { Button } from "@avazal/ui/components/button";
import { useShortAge } from "@avazal/ui/hooks/use-relative-time";
import { HealthItemRow } from "@/components/settings/sending-health/health-item-row";
import { HealthStatePill } from "@/components/settings/sending-health/health-state-pill";
import { SettingsList } from "@/components/settings/settings-list";
import { checkedLabel, domainSummary } from "@/settings/health-view";

export function DomainHealthBlock({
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
    <section aria-label={health.domain} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex items-center gap-2">
            <h2 className="truncate font-medium text-[13px] text-ink leading-5">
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
            {checking ? "Checking…" : "Check again"}
          </Button>
        )}
      </div>
      <SettingsList>
        {health.items.map((item) => (
          <HealthItemRow item={item} key={item.id} />
        ))}
      </SettingsList>
    </section>
  );
}
