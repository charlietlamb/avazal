import { List } from "@avazal/ui/components/list/list";
import type { ReactNode } from "react";
import { SettingsLane } from "@/components/settings/layout/settings-lane";

export function SettingsControlRow({
  children,
  title,
}: {
  readonly children: ReactNode;
  readonly title: string;
}) {
  return (
    <List.Row>
      <List.Content>
        <List.Title>{title}</List.Title>
      </List.Content>
      <SettingsLane kind="control">{children}</SettingsLane>
    </List.Row>
  );
}
