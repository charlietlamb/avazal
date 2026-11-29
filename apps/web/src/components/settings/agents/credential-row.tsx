import type { Connection } from "@avazal/schema/agents/connections/connection";
import { Badge } from "@avazal/ui/components/badge/badge";
import { List } from "@avazal/ui/components/list/list";
import { accessHint, credentialLabel } from "@/agents/agent-labels";
import { AgentMark } from "@/components/agents/agent-mark";
import { SettingsLane } from "@/components/settings/layout/settings-lane";
import { SettingsRowMenu } from "@/components/settings/layout/settings-row-menu";

export function CredentialRow({
  credential,
  onRemove,
}: {
  readonly credential: Connection;
  readonly onRemove: () => void;
}) {
  const broken = credential.status === "broken";
  const label = credentialLabel(credential);
  return (
    <List.Row data-credential={credential.id}>
      <AgentMark harness={credential.harness} size={20} />
      <List.Content>
        <List.Title>{label}</List.Title>
        <List.Description className="truncate">
          {credential.principal} · {accessHint(credential.access)}
        </List.Description>
      </List.Content>
      <SettingsLane kind="status">
        <Badge variant="status">
          <Badge.Dot tone={broken ? "error" : "ok"} />
          {credential.shared ? "Team" : "Personal"}
          {broken ? " · Needs fixing" : ""}
        </Badge>
      </SettingsLane>
      <SettingsRowMenu
        actions={
          credential.mine
            ? [{ label: "Remove", onSelect: onRemove, danger: true }]
            : []
        }
        label={label}
      />
    </List.Row>
  );
}
