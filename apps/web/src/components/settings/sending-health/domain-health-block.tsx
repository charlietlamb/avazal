import type { DomainHealth } from "@avazal/schema/deliverability";
import { Button } from "@avazal/ui/components/button";
import { useShortAge } from "@avazal/ui/hooks/use-relative-time";
import { HealthItemRow } from "@/components/settings/sending-health/health-item-row";
import { HealthStatePill } from "@/components/settings/sending-health/health-state-pill";
import { PostmasterCard } from "@/components/settings/sending-health/postmaster-card";
import { SettingsList } from "@/components/settings/settings-list";
import { checkedLabel, domainSummary } from "@/settings/health-view";
import { visibleItems } from "@/settings/postmaster-view";

export function DomainHealthBlock({
  checking,
  failed,
  health,
  onPostmaster,
  onRecheck,
  postmasterBusy,
  postmasterFailed,
}: {
  readonly checking: boolean;
  readonly failed: boolean;
  readonly health: DomainHealth;
  readonly onPostmaster: () => void;
  readonly onRecheck: () => void;
  readonly postmasterBusy: boolean;
  readonly postmasterFailed: boolean;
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
        {visibleItems(health).map((item) => (
          <HealthItemRow item={item} key={item.id} />
        ))}
      </SettingsList>
      {health.postmaster ? (
        <PostmasterCard
          busy={postmasterBusy}
          failed={postmasterFailed}
          onSetUp={onPostmaster}
          setup={health.postmaster}
        />
      ) : null}
    </section>
  );
}
