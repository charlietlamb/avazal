import type { CredentialView } from "@avazal/schema/agents/runs/credentials-api";
import { Badge } from "@avazal/ui/components/badge/badge";
import { Button } from "@avazal/ui/components/buttons/button";
import { List } from "@avazal/ui/components/list/list";
import { credentialLabel } from "@/agents/agent-labels";
import { AgentMark } from "@/components/agents/agent-mark";
import { SettingsLane } from "@/components/settings/layout/settings-lane";

export function CredentialRow({
  credential,
  onRemove,
}: {
  readonly credential: CredentialView;
  readonly onRemove: () => void;
}) {
  const broken = credential.status === "broken";
  return (
    <List.Row data-credential={credential.id}>
      <AgentMark className="size-5" harness={credential.harness} />
      <List.Content>
        <List.Title>{credentialLabel(credential)}</List.Title>
        <List.Description className="truncate">
          {credential.principal} · {credential.hint}
        </List.Description>
      </List.Content>
      <SettingsLane kind="action">
        {credential.mine ? (
          <Button onClick={onRemove} size="mail" variant="line">
            Remove
          </Button>
        ) : null}
      </SettingsLane>
      <SettingsLane kind="status">
        <Badge variant="status">
          <Badge.Dot tone={broken ? "warning" : "ok"} />
          {credential.shared ? "Team" : "Personal"}
          {broken ? " · Needs fixing" : ""}
        </Badge>
      </SettingsLane>
    </List.Row>
  );
}
