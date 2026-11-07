import type { RampProgress } from "@avazal/schema/mail/sending/deliverability";
import { Switch } from "@avazal/ui/components/inputs/switch";
import { List } from "@avazal/ui/components/list/list";
import { WarmUpRow } from "@/components/settings/sending-health/warm-up-row";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsLane } from "@/components/settings/settings-lane";

export function WarmUpGroup({
  busy,
  domain,
  enabled,
  onToggle,
  ramps,
}: {
  readonly busy: boolean;
  readonly domain: string;
  readonly enabled: boolean;
  readonly onToggle: (enabled: boolean) => void;
  readonly ramps: readonly RampProgress[];
}) {
  const switchId = `warm-up-${domain}`;
  return (
    <SettingsCard>
      <List.Row>
        <List.Content>
          <List.Title>
            <label htmlFor={switchId}>Warm-up pace notes</label>
          </List.Title>
          <List.Description>
            Tells you when you pass the day's pace. Never holds a send.
          </List.Description>
        </List.Content>
        <SettingsLane kind="control">
          <Switch
            checked={enabled}
            disabled={busy}
            id={switchId}
            onCheckedChange={onToggle}
          />
        </SettingsLane>
      </List.Row>
      {enabled
        ? ramps.map((ramp) => <WarmUpRow key={ramp.mailbox} ramp={ramp} />)
        : null}
    </SettingsCard>
  );
}
