import type {
  DomainHealth,
  SuppressedRecipient,
} from "@avazal/schema/deliverability";
import { HealthItemRow } from "@/components/settings/sending-health/health-item-row";
import { PostmasterSetupRow } from "@/components/settings/sending-health/postmaster-setup-row";
import { SettingsGroup } from "@/components/settings/settings-group";
import { SettingsList } from "@/components/settings/settings-list";
import { postmasterRow } from "@/settings/postmaster-view";

const NONE: readonly SuppressedRecipient[] = [];

export function PostmasterGroup({
  busy,
  failed,
  health,
  onSetUp,
}: {
  readonly busy: boolean;
  readonly failed: boolean;
  readonly health: DomainHealth;
  readonly onSetUp: () => void;
}) {
  const row = postmasterRow(health);
  if (row === undefined) {
    return null;
  }
  return (
    <SettingsGroup
      description="Spam rate as Gmail reports it. Google asks senders to stay under 0.1%."
      heading="h3"
      title="Google Postmaster"
    >
      <SettingsList>
        {row._tag === "Setup" ? (
          <PostmasterSetupRow
            busy={busy}
            failed={failed}
            onSetUp={onSetUp}
            setup={row.setup}
          />
        ) : (
          <HealthItemRow
            evidence
            item={row.item}
            laned={false}
            suppressed={NONE}
          />
        )}
      </SettingsList>
    </SettingsGroup>
  );
}
