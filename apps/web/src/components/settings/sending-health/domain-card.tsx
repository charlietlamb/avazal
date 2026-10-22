import type { DomainHealth } from "@avazal/schema/deliverability";
import { useShortAge } from "@avazal/ui/hooks/use-relative-time";
import { HealthStatePill } from "@/components/settings/sending-health/health-state-pill";
import { SettingsList } from "@/components/settings/settings-list";
import { checkedLabel } from "@/settings/health-view";

function CheckedNote({
  checkedAt,
  checking,
  failed,
}: {
  readonly checkedAt: Date;
  readonly checking: boolean;
  readonly failed: boolean;
}) {
  const age = useShortAge(checkedAt);
  if (failed) {
    return (
      <p className="text-destructive text-xs leading-4" role="alert">
        Couldn't check again. Try in a minute.
      </p>
    );
  }
  if (checking) {
    return <p className="text-ink-faint text-xs leading-4">Checking…</p>;
  }
  return (
    <p className="text-ink-faint text-xs leading-4">
      {age ? checkedLabel(age) : null}
    </p>
  );
}

export function DomainCard({
  checking,
  failed,
  health,
}: {
  readonly checking: boolean;
  readonly failed: boolean;
  readonly health: DomainHealth;
}) {
  return (
    <SettingsList>
      <div className="flex min-h-13 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <h2 className="truncate font-medium text-ink text-sm leading-5">
            {health.domain}
          </h2>
          <HealthStatePill state={health.state} />
        </div>
        <CheckedNote
          checkedAt={health.checkedAt}
          checking={checking}
          failed={failed}
        />
      </div>
    </SettingsList>
  );
}
