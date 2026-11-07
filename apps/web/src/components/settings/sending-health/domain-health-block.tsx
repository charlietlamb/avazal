import type { DomainHealth } from "@avazal/schema/mail/sending/deliverability";
import { DomainCard } from "@/components/settings/sending-health/domain-card";
import { HealthGroupList } from "@/components/settings/sending-health/health-group-list";
import { PostmasterGroup } from "@/components/settings/sending-health/postmaster-group";
import { useSendingHealth } from "@/components/settings/sending-health/sending-health-provider";
import { WarmUpGroup } from "@/components/settings/sending-health/warm-up-group";
import { HEALTH_GROUPS } from "@/settings/health/health-view";

export function DomainHealthBlock({
  health,
}: {
  readonly health: DomainHealth;
}) {
  const { state, actions } = useSendingHealth();
  const { domain } = health;
  return (
    <section aria-label={domain} className="flex flex-col gap-4">
      <DomainCard
        checking={state.checking(domain)}
        failed={state.failed(domain)}
        health={health}
      />
      {HEALTH_GROUPS.map((group) => (
        <HealthGroupList group={group} health={health} key={group.title} />
      ))}
      <WarmUpGroup
        busy={state.warmUpBusy(domain)}
        domain={domain}
        enabled={health.warmUp}
        onToggle={(enabled) => actions.setWarmUp(domain, enabled)}
        ramps={health.ramps}
      />
      <PostmasterGroup
        busy={state.postmasterBusy(domain)}
        failed={state.postmasterFailed(domain)}
        health={health}
        onSetUp={() => actions.setUpPostmaster(domain)}
      />
    </section>
  );
}
