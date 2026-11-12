import type { AgentIdentity } from "@avazal/schema/agents/identity";
import { Button } from "@avazal/ui/components/buttons/button";
import { List } from "@avazal/ui/components/list/list";
import { IdentityAvatar } from "@/components/settings/agents/identity-avatar";
import { IdentityStatus } from "@/components/settings/agents/identity-status";
import { SettingsLane } from "@/components/settings/layout/settings-lane";
import { identitySummary } from "@/settings/agents/identity-view";

export function IdentityRow({
  identity,
  keys,
  onCreateKey,
  onEdit,
}: {
  readonly identity: AgentIdentity;
  readonly keys: number;
  readonly onCreateKey: () => void;
  readonly onEdit: () => void;
}) {
  return (
    <List.Row className="relative" data-identity={identity.handle}>
      <List.RowLink
        aria-label={`Edit ${identity.name}`}
        render={<button onClick={onEdit} type="button" />}
      />
      <IdentityAvatar
        avatarUrl={identity.avatarUrl}
        handle={identity.handle}
        name={identity.name}
        picture={identity.picture}
      />
      <List.Content>
        <List.Title>{identity.name}</List.Title>
        <List.Description className="truncate">
          {identitySummary(identity)}
        </List.Description>
      </List.Content>
      <SettingsLane kind="action">
        <Button
          className="relative z-10"
          onClick={onCreateKey}
          size="mail"
          variant="line"
        >
          Create key
        </Button>
      </SettingsLane>
      <SettingsLane kind="status">
        <IdentityStatus enabled={identity.enabled} keys={keys} />
      </SettingsLane>
    </List.Row>
  );
}
