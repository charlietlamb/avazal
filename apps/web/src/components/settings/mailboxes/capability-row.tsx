import type { GrantState } from "@avazal/schema/deliverability";
import { Button } from "@avazal/ui/components/button";
import { StatusPill } from "@avazal/ui/components/status-pill";
import { AddressBookIcon, CalendarBlankIcon } from "@phosphor-icons/react";
import { SettingsRow } from "@/components/settings/settings-row";
import { startPermissionUpdate } from "@/errors/show-error-toast";
import {
  capabilityRowView,
  type MailboxCapability,
} from "@/settings/capability-row";

const ICONS = { calendar: CalendarBlankIcon, contacts: AddressBookIcon };

export function CapabilityRow({
  accountId,
  capability,
  grant,
}: {
  readonly accountId: string;
  readonly capability: MailboxCapability;
  readonly grant: GrantState;
}) {
  const view = capabilityRowView(capability, grant);
  const Icon = ICONS[capability];
  return (
    <SettingsRow
      description={view.description}
      leading={
        <span className="flex size-7.5 shrink-0 items-center justify-center">
          <Icon aria-hidden="true" className="size-4 text-icon" />
        </span>
      }
      status={
        view.status ? (
          <StatusPill tone={view.status.tone}>{view.status.label}</StatusPill>
        ) : (
          <Button
            onClick={() => startPermissionUpdate(capability, accountId)}
            size="mail"
            variant="line"
          >
            {view.action}
          </Button>
        )
      }
      title={view.title}
    />
  );
}
