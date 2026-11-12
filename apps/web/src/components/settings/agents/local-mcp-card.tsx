import type { AgentIdentity } from "@avazal/schema/agents/identity";
import { Button } from "@avazal/ui/components/buttons/button";
import { CopyButton } from "@avazal/ui/components/buttons/copy-button";
import { Switch } from "@avazal/ui/components/inputs/switch";
import { List } from "@avazal/ui/components/list/list";
import { SettingsCard } from "@/components/settings/layout/settings-card";
import { SettingsLane } from "@/components/settings/layout/settings-lane";
import {
  localMcpAvailable,
  useLocalMcp,
} from "@/settings/agents/use-local-mcp";

const SWITCH_ID = "local-mcp";

const CLIENT_LABELS: Record<string, string> = {
  "claude-code": "Claude Code",
  codex: "Codex",
  cursor: "Cursor",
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
  const view = status.data;
  const nameOf = (identityId: string) =>
    identities.find((identity) => identity.id === identityId)?.name ??
    "a removed identity";
  return (
    <SettingsCard title="This computer">
      <List.Row>
        <List.Content>
          <List.Title>
            <label htmlFor={SWITCH_ID}>Use from this computer</label>
          </List.Title>
          <List.Description>
            Local agents like Claude Code connect without a key. Only programs
            on this computer can reach it.
          </List.Description>
        </List.Content>
        <SettingsLane kind="control">
          <Switch
            checked={view?.enabled ?? false}
            disabled={view === undefined || change.isPending}
            id={SWITCH_ID}
            onCheckedChange={(enabled) => change.mutate({ enabled })}
          />
        </SettingsLane>
      </List.Row>
      {view?.enabled ? (
        <List.Row>
          <List.Content>
            <List.Title>Add to Claude Code</List.Title>
            <List.Description className="truncate font-mono">
              {addCommand(view.url)}
            </List.Description>
          </List.Content>
          <SettingsLane kind="control">
            <CopyButton label="Copy command" value={addCommand(view.url)} />
          </SettingsLane>
        </List.Row>
      ) : null}
      {view?.enabled
        ? view.clients.map(({ client, identityId }) => (
            <List.Row key={client}>
              <List.Content>
                <List.Title>
                  {CLIENT_LABELS[client] ?? client} posts as{" "}
                  {nameOf(identityId)}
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
          ))
        : null}
    </SettingsCard>
  );
}
