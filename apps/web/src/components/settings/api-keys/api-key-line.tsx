import { List } from "@avazal/ui/components/list/list";
import type { Icon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { SettingsLane } from "@/components/settings/layout/settings-lane";

export function ApiKeyLine({
  action,
  icon: LineIcon,
  description,
  name,
}: {
  readonly action: ReactNode;
  readonly description: string;
  readonly icon: Icon;
  readonly name: string;
}) {
  return (
    <List.Row>
      <span className="flex size-7.5 shrink-0 items-center justify-center rounded-tile bg-soft text-icon">
        <LineIcon className="size-3.5" />
      </span>
      <List.Content>
        <List.Title>{name}</List.Title>
        <List.Description>{description}</List.Description>
      </List.Content>
      <SettingsLane kind="action">
        <span className="flex min-h-10 items-center">{action}</span>
      </SettingsLane>
    </List.Row>
  );
}
