import type { DomainHealth } from "@avazal/schema/deliverability";
import { HealthItemRow } from "@/components/settings/sending-health/health-item-row";
import { SettingsGroup } from "@/components/settings/settings-group";
import { SettingsList } from "@/components/settings/settings-list";
import { groupItems, type HealthGroup } from "@/settings/health-view";

export function HealthGroupList({
  group,
  health,
}: {
  readonly group: HealthGroup;
  readonly health: DomainHealth;
}) {
  const items = groupItems(health, group);
  if (items.length === 0) {
    return null;
  }
  const laned =
    group.suppressedOn !== undefined && health.suppressed.length > 0;
  return (
    <SettingsGroup
      description={group.description(health.domain)}
      heading="h3"
      title={group.title}
    >
      <SettingsList>
        {items.map((item) => (
          <HealthItemRow
            evidence={group.evidence}
            item={item}
            key={item.id}
            laned={laned}
            suppressed={item.id === group.suppressedOn ? health.suppressed : []}
          />
        ))}
      </SettingsList>
    </SettingsGroup>
  );
}
