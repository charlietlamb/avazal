import type { AgentIdentity } from "@avazal/schema/agents/identity";
import { clientLabelOf } from "@avazal/schema/agents/pick-identity";
import type { LocalMcpStatus } from "@avazal/schema/desktop/desktop";
import { Badge } from "@avazal/ui/components/badge/badge";
import { Button } from "@avazal/ui/components/buttons/button";
import { CopyButton } from "@avazal/ui/components/buttons/copy-button";
import { List } from "@avazal/ui/components/list/list";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { SettingsCard } from "@/components/settings/layout/settings-card";
import { SettingsLane } from "@/components/settings/layout/settings-lane";
import {
  localMcpAvailable,
  useLocalMcp,
} from "@/settings/agents/use-local-mcp";

const LOADING: LocalMcpStatus = {
  running: true,
  url: "http://127.0.0.1:00000/mcp",
  clients: [],
};

const addCommand = (url: string) =>
  `claude mcp add --transport http avazal ${url}`;

export function LocalMcpCard({
  identities,
}: {
  readonly identities: readonly AgentIdentity[];
}) {
  const { status, change } = useLocalMcp();
  if (!localMcpAvailable) {
    return null;
  }
  const view = status.data ?? LOADING;
  const loading = status.data === undefined;
  const nameOf = (identityId: string) =>
    identities.find((identity) => identity.id === identityId)?.name ??
    "a removed identity";
  return (
    <SettingsCard title="This computer">
      <List.Row>
        <SkeletonScope loading={loading}>
          <List.Content>
            <List.Title>Local agents</List.Title>
            <List.Description>
              Local agents like Claude Code connect without a key. Only programs
              on this computer can reach it.
            </List.Description>
          </List.Content>
          <SettingsLane kind="status">
            <Badge variant="status">
              <Badge.Dot tone={view.running ? "ok" : "warning"} />
              {view.running ? "Enabled" : "Unavailable"}
            </Badge>
          </SettingsLane>
        </SkeletonScope>
      </List.Row>
      <List.Row>
        <SkeletonScope loading={loading}>
          <List.Content>
            <List.Title>Add to Claude Code</List.Title>
            <List.Description className="truncate font-mono">
              {addCommand(view.url)}
            </List.Description>
          </List.Content>
          <SettingsLane kind="control">
            <CopyButton label="Copy command" value={addCommand(view.url)} />
          </SettingsLane>
        </SkeletonScope>
      </List.Row>
      {view.clients.map(({ client, identityId }) => (
        <List.Row key={client}>
          <List.Content>
            <List.Title>
              {clientLabelOf(client)} posts as {nameOf(identityId)}
            </List.Title>
          </List.Content>
          <SettingsLane kind="action">
            <Button
              disabled={change.isPending}
              onClick={() => change.mutate({ forget: client })}
              size="mail"
              variant="line"
            >
              Change
            </Button>
          </SettingsLane>
        </List.Row>
      ))}
    </SettingsCard>
  );
}
