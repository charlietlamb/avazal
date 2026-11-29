import type { AgentIdentity } from "@avazal/schema/agents/identity";
import { clientLabelOf } from "@avazal/schema/agents/pick-identity";
import type {
  LocalMcpChange,
  LocalMcpStatus,
} from "@avazal/schema/desktop/desktop";
import {
  type CliCommand,
  LOCAL_AGENTS,
  type LocalAgent,
} from "@avazal/schema/desktop/local-mcp";
import { Badge } from "@avazal/ui/components/badge/badge";
import { Button } from "@avazal/ui/components/buttons/button";
import { CopyButton } from "@avazal/ui/components/buttons/copy-button";
import { List } from "@avazal/ui/components/list/list";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { AgentMark } from "@/components/agents/agent-mark";
import { SettingsCard } from "@/components/settings/layout/settings-card";
import { SettingsLane } from "@/components/settings/layout/settings-lane";
import {
  localMcpAvailable,
  useLocalMcp,
} from "@/settings/agents/use-local-mcp";

const LOADING: LocalMcpStatus = {
  running: true,
  cli: { command: "/Applications/Avazal.app/bin/avazal", args: ["mcp"] },
  agents: LOCAL_AGENTS.map((agent) => ({ agent, added: false })),
  clients: [],
};

const SHELL_SAFE = /^[\w@%+=:,./-]+$/;

const shellWord = (word: string) =>
  SHELL_SAFE.test(word) ? word : `'${word.replaceAll("'", "'\\''")}'`;

const commandLine = ({ command, args }: CliCommand) =>
  [command, ...args].map(shellWord).join(" ");

const isLocalAgent = (client: string): client is LocalAgent =>
  LOCAL_AGENTS.some((agent) => agent === client);

const MARKS = {
  "claude-code": "claude",
  codex: "codex",
  cursor: "cursor",
} as const;

const noteOf = (
  agent: LocalAgent,
  added: boolean,
  postsAs: string | undefined
) => {
  const label = clientLabelOf(agent);
  if (!added) {
    return `Adds Avazal to ${label}’s servers`;
  }
  return postsAs === undefined
    ? "added · restart to connect"
    : `added · posts as ${postsAs}`;
};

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
  const postsAs = (client: string) =>
    view.clients.find((remembered) => remembered.client === client);
  const action = (label: string, next: LocalMcpChange) => (
    <SettingsLane kind="action">
      <Button
        disabled={change.isPending}
        onClick={() => change.mutate(next)}
        size="mail-sm"
        variant="outline"
      >
        {label}
      </Button>
    </SettingsLane>
  );
  return (
    <SettingsCard title="This computer">
      <List.Row>
        <SkeletonScope loading={loading}>
          <List.Content>
            <List.Title>Local agents</List.Title>
            <List.Description>
              Agents on this computer post through Avazal without a key.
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
      {view.agents.map(({ agent, added }) => {
        const remembered = postsAs(agent);
        return (
          <List.Row key={agent}>
            <SkeletonScope loading={loading}>
              <AgentMark harness={MARKS[agent]} size={20} />
              <List.Content>
                <List.Title>{clientLabelOf(agent)}</List.Title>
                <List.Description>
                  {noteOf(
                    agent,
                    added,
                    remembered && nameOf(remembered.identityId)
                  )}
                </List.Description>
              </List.Content>
              {remembered !== undefined && action("Change", { forget: agent })}
              {action(added ? "Remove" : "Add", {
                set: { agent, added: !added },
              })}
            </SkeletonScope>
          </List.Row>
        );
      })}
      {view.clients
        .filter(({ client }) => !isLocalAgent(client))
        .map(({ client, identityId }) => (
          <List.Row key={client}>
            <List.Content>
              <List.Title>
                {clientLabelOf(client)} posts as {nameOf(identityId)}
              </List.Title>
            </List.Content>
            {action("Change", { forget: client })}
          </List.Row>
        ))}
      <List.Row>
        <SkeletonScope loading={loading}>
          <List.Content>
            <List.Title>Other agents</List.Title>
            <List.Description className="truncate font-mono">
              {commandLine(view.cli)}
            </List.Description>
          </List.Content>
          <SettingsLane kind="control">
            <CopyButton label="Copy command" value={commandLine(view.cli)} />
          </SettingsLane>
        </SkeletonScope>
      </List.Row>
    </SettingsCard>
  );
}
