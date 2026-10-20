import type { RampProgress } from "@avazal/schema/deliverability";
import { WarmUpRow } from "@/components/settings/sending-health/warm-up-row";
import { SettingsGroup } from "@/components/settings/settings-group";
import { SettingsList } from "@/components/settings/settings-list";

export function WarmUpGroup({
  ramps,
}: {
  readonly ramps: readonly RampProgress[];
}) {
  if (ramps.length === 0) {
    return null;
  }
  return (
    <SettingsGroup
      description="Avazal paces mail to people you haven't written to before, so receivers learn to trust you."
      heading="h3"
      title="Warm-up"
    >
      <SettingsList>
        {ramps.map((ramp) => (
          <WarmUpRow key={ramp.mailbox} ramp={ramp} />
        ))}
      </SettingsList>
    </SettingsGroup>
  );
}
