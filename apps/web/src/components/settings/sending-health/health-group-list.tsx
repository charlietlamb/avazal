import type { DomainHealth } from "@avazal/schema/mail/sending/deliverability";
import { SettingsCard } from "@/components/settings/layout/settings-card";
import { HealthItemRow } from "@/components/settings/sending-health/health-item-row";
import {
  groupItems,
  type HealthGroup,
  openFixItem,
} from "@/settings/health/health-view";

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
  const open = openFixItem(health);
  const caretLane = items.some(
    (item) =>
      (item.fix !== undefined && item.state !== "good") ||
      (item.id === group.suppressedOn && health.suppressed.length > 0)
  );
  return (
    <SettingsCard title={group.title} trailing={group.trailing}>
      {items.map((item) => (
        <HealthItemRow
          caretLane={caretLane}
          defaultOpen={item.id === open}
          evidence={group.evidence}
          item={item}
          key={item.id}
          suppressed={item.id === group.suppressedOn ? health.suppressed : []}
        />
      ))}
    </SettingsCard>
  );
}
