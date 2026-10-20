import type { DomainHealth } from "@avazal/schema/deliverability";
import { DomainHeader } from "@/components/settings/sending-health/domain-header";
import { HealthGroupList } from "@/components/settings/sending-health/health-group-list";
import { PostmasterGroup } from "@/components/settings/sending-health/postmaster-group";
import { WarmUpGroup } from "@/components/settings/sending-health/warm-up-group";
import { HEALTH_GROUPS } from "@/settings/health-view";

export function DomainHealthBlock({
  checking,
  failed,
  health,
  onPostmaster,
  onRecheck,
  onWarmUp,
  postmasterBusy,
  postmasterFailed,
  warmUpBusy,
}: {
  readonly checking: boolean;
  readonly failed: boolean;
  readonly health: DomainHealth;
  readonly onPostmaster: () => void;
  readonly onRecheck: () => void;
  readonly onWarmUp: (enabled: boolean) => void;
  readonly postmasterBusy: boolean;
  readonly postmasterFailed: boolean;
  readonly warmUpBusy: boolean;
}) {
  return (
    <section aria-label={health.domain} className="flex flex-col gap-10">
      <DomainHeader
        checking={checking}
        failed={failed}
        health={health}
        onRecheck={onRecheck}
      />
      {HEALTH_GROUPS.map((group) => (
        <HealthGroupList group={group} health={health} key={group.title} />
      ))}
      <WarmUpGroup
        busy={warmUpBusy}
        domain={health.domain}
        enabled={health.warmUp}
        onToggle={onWarmUp}
        ramps={health.ramps}
      />
      <PostmasterGroup
        busy={postmasterBusy}
        failed={postmasterFailed}
        health={health}
        onSetUp={onPostmaster}
      />
    </section>
  );
}
