import type { Connection } from "@avazal/schema/agents/connections/connection";
import type { AgentIdentity } from "@avazal/schema/agents/identity";
import type { BotStatus } from "@avazal/schema/agents/identity-posting";
import { Badge } from "@avazal/ui/components/badge/badge";
import { List } from "@avazal/ui/components/list/list";
import { IdentityAvatar } from "@/components/settings/agents/identities/identity-avatar";
import { IdentityStatusPill } from "@/components/settings/agents/identities/identity-status-pill";
import { SettingsLane } from "@/components/settings/layout/settings-lane";
import { SettingsRowMenu } from "@/components/settings/layout/settings-row-menu";
import { frontsLabel, postingLabel } from "@/settings/agents/identity-view";

export function IdentityRow({
  bot,
  connections,
  identity,
  keys,
  onCreateKey,
  onDelete,
  onEdit,
}: {
  readonly bot: BotStatus | undefined;
  readonly connections: readonly Connection[];
  readonly identity: AgentIdentity;
  readonly keys: number;
  readonly onCreateKey: () => void;
  readonly onDelete: () => void;
  readonly onEdit: () => void;
}) {
  const summary = [
    `@${identity.handle}`,
    frontsLabel(identity.fronts, connections),
    postingLabel(identity),
  ].join(" · ");
  return (
    <List.Row
      className="relative h-12 flex-nowrap gap-3 py-0 pr-3 pl-4"
      data-identity={identity.handle}
    >
      <List.RowLink
        aria-label={`Edit ${identity.name}`}
        render={<button onClick={onEdit} type="button" />}
      />
      <IdentityAvatar
        handle={identity.handle}
        name={identity.name}
        picture={identity.picture}
        size={20}
      />
      <span className="w-22 shrink-0 break-words font-medium text-ink text-label">
        {identity.name}
      </span>
      <span className="min-w-0 flex-1 text-ink-muted text-label">
        {summary}
      </span>
      <Badge size="sm" variant="chip">
        {identity.scope === "org" ? "Org" : "Personal"}
      </Badge>
      <SettingsLane kind="status">
        <IdentityStatusPill bot={bot} identity={identity} keys={keys} />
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
