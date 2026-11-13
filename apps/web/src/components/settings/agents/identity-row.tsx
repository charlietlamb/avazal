import type { AgentIdentity } from "@avazal/schema/agents/identity";
import { List } from "@avazal/ui/components/list/list";
import { IdentityAvatar } from "@/components/settings/agents/identity-avatar";
import { IdentityStatus } from "@/components/settings/agents/identity-status";
import { SettingsLane } from "@/components/settings/layout/settings-lane";
import { SettingsRowMenu } from "@/components/settings/layout/settings-row-menu";
import { identitySummary } from "@/settings/agents/identity-view";

export function IdentityRow({
  identity,
  keys,
  onCreateKey,
  onDelete,
  onEdit,
}: {
  readonly identity: AgentIdentity;
  readonly keys: number;
  readonly onCreateKey: () => void;
  readonly onDelete: () => void;
  readonly onEdit: () => void;
}) {
  return (
    <List.Row className="relative" data-identity={identity.handle}>
      <List.RowLink
        aria-label={`Edit ${identity.name}`}
        render={<button onClick={onEdit} type="button" />}
      />
      <IdentityAvatar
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
      <SettingsLane kind="status">
        <IdentityStatus enabled={identity.enabled} keys={keys} />
      </SettingsLane>
      <SettingsRowMenu
        actions={[
          { label: "Edit", onSelect: onEdit },
          { label: "Create key", onSelect: onCreateKey },
          { label: "Delete", onSelect: onDelete, danger: true },
        ]}
        label={identity.name}
      />
    </List.Row>
  );
}
