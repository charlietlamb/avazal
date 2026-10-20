import type { RampProgress } from "@avazal/schema/deliverability";
import { Switch } from "@avazal/ui/components/switch";
import { WarmUpRow } from "@/components/settings/sending-health/warm-up-row";
import { SettingsGroup } from "@/components/settings/settings-group";
import { SettingsList } from "@/components/settings/settings-list";
import { SettingsRow } from "@/components/settings/settings-row";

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
    <SettingsGroup
      description="Past the day's limit, mail to people you haven't written to before waits for the next working day, so receivers learn to trust you."
      heading="h3"
      title="Warm-up"
    >
      <SettingsList>
        <SettingsRow
          control={
            <Switch
              checked={enabled}
              disabled={busy}
              id={switchId}
              onCheckedChange={onToggle}
            />
          }
          description={
            enabled
              ? "On. New mailboxes start at a small daily limit for new contacts that grows over six weeks."
              : "Off. Send always sends straight away."
          }
          htmlFor={switchId}
          title="Pace mail to new contacts"
        />
        {enabled
          ? ramps.map((ramp) => <WarmUpRow key={ramp.mailbox} ramp={ramp} />)
          : null}
      </SettingsList>
    </SettingsGroup>
  );
}
