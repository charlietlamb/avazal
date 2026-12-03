import type { GrantState } from "@avazal/schema/providers/capability";
import { Badge } from "@avazal/ui/components/badge/badge";
import { Button } from "@avazal/ui/components/buttons/button";
import { List } from "@avazal/ui/components/list/list";
import { CalendarBlankIcon } from "@phosphor-icons/react";
import { SettingsLane } from "@/components/settings/layout/settings-lane";
import { startPermissionUpdate } from "@/errors/show-error-toast";
import {
  capabilityRowView,
  type MailboxCapability,
} from "@/settings/forms/capability-row";

const ICONS = { calendar: CalendarBlankIcon };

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
        {view.description === null ? null : (
          <List.Description>{view.description}</List.Description>
        )}
      </List.Content>
      <SettingsLane kind="status">
        {view.status ? (
          <Badge variant="status">
            <Badge.Dot tone={view.status.tone} />
            {view.status.label}
          </Badge>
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
