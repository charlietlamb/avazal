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
      description="A new mailbox earns trust by writing to a few more new people each week. Avazal tells you when you pass the day's pace. It never holds a send."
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
              ? "On. The composer notes when you pass today's pace for new contacts."
              : "Off. No pace notes."
          }
          htmlFor={switchId}
          title="Warm-up pace notes"
        />
        {enabled
          ? ramps.map((ramp) => <WarmUpRow key={ramp.mailbox} ramp={ramp} />)
          : null}
      </SettingsList>
    </SettingsGroup>
  );
}
