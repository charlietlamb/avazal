import type { RampProgress } from "@avazal/schema/deliverability";
import { Switch } from "@avazal/ui/components/switch";
import { WarmUpRow } from "@/components/settings/sending-health/warm-up-row";
import { SettingsCard } from "@/components/settings/settings-card";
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
    <SettingsCard>
      <SettingsRow
        control={
          <Switch
            checked={enabled}
            disabled={busy}
            id={switchId}
            onCheckedChange={onToggle}
          />
        }
        description="Tells you when you pass the day's pace. Never holds a send."
        htmlFor={switchId}
        title="Warm-up pace notes"
      />
      {enabled
        ? ramps.map((ramp) => <WarmUpRow key={ramp.mailbox} ramp={ramp} />)
        : null}
    </SettingsCard>
  );
}
