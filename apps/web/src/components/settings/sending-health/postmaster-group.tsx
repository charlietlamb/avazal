import type {
  DomainHealth,
  SuppressedRecipient,
} from "@avazal/schema/mail/sending/deliverability";
import { SettingsCard } from "@/components/settings/layout/settings-card";
import { HealthItemRow } from "@/components/settings/sending-health/health-item-row";
import { PostmasterSetupRow } from "@/components/settings/sending-health/postmaster-setup-row";
import { postmasterRow } from "@/settings/health/postmaster-view";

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
    <SettingsCard>
      {row._tag === "Setup" ? (
        <PostmasterSetupRow
          busy={busy}
          failed={failed}
          onSetUp={onSetUp}
          setup={row.setup}
        />
      ) : (
        <HealthItemRow
          caretLane={false}
          defaultOpen={false}
          evidence
          item={row.item}
          suppressed={NONE}
        />
      )}
    </SettingsCard>
  );
}
