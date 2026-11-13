import type { ChannelAutomation } from "@avazal/schema/desktop/slack/slack-channel-requests";
import { LightningIcon } from "@phosphor-icons/react";
import { DetailsRow } from "@/components/chat/details/details-row";

export function AutomationRow({
  automation,
}: {
  readonly automation: ChannelAutomation | null;
}) {
  return (
    <DetailsRow
      description={
        automation === null
          ? null
          : automation.description || "Runs from this channel"
      }
      leading={<LightningIcon aria-hidden="true" />}
      title={automation?.name ?? null}
    />
  );
}
