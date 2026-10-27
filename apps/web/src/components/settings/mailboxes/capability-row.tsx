import type { GrantState } from "@avazal/schema/deliverability";
import { Button } from "@avazal/ui/components/button";
import { List } from "@avazal/ui/components/list";
import { StatusPill } from "@avazal/ui/components/status-pill";
import { AddressBookIcon, CalendarBlankIcon } from "@phosphor-icons/react";
import { SettingsLane } from "@/components/settings/settings-lane";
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
    <List.Row>
      <span className="flex size-7.5 shrink-0 items-center justify-center">
        <Icon aria-hidden="true" className="size-4 text-icon" />
      </span>
      <List.Content>
        <List.Title>{view.title}</List.Title>
        <List.Description>{view.description}</List.Description>
      </List.Content>
      <SettingsLane kind="status">
        {view.status ? (
          <StatusPill tone={view.status.tone}>{view.status.label}</StatusPill>
        ) : (
          <Button
            onClick={() => startPermissionUpdate(capability, accountId)}
            size="mail"
            variant="line"
          >
            {view.action}
          </Button>
        )}
      </SettingsLane>
    </List.Row>
  );
}
