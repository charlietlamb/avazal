import type { AgentIdentity } from "@avazal/schema/agents/identity";
import { clientLabelOf } from "@avazal/schema/agents/pick-identity";
import type {
  LocalMcpChange,
  LocalMcpStatus,
} from "@avazal/schema/desktop/desktop";
import {
  LOCAL_AGENTS,
  type LocalAgent,
} from "@avazal/schema/desktop/local-mcp";
import { Badge } from "@avazal/ui/components/badge/badge";
import { Button } from "@avazal/ui/components/buttons/button";
import { List } from "@avazal/ui/components/list/list";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { cn } from "@avazal/ui/lib/utils";
import { AgentMark } from "@/components/agents/agent-mark";
import { LocalMcpRow } from "@/components/settings/agents/local-mcp-row";
import { OtherAgentMark } from "@/components/settings/agents/other-agent-mark";
import { OtherAgentsRow } from "@/components/settings/agents/other-agents-row";
import { SettingsCard } from "@/components/settings/layout/settings-card";
import { SettingsLane } from "@/components/settings/layout/settings-lane";
import {
  localMcpAvailable,
  useLocalMcp,
} from "@/settings/agents/use-local-mcp";

const LOADING: LocalMcpStatus = {
  running: true,
  cli: {
    command: "/Applications/Avazal.app/Contents/Resources/bin/avazal",
    args: ["mcp"],
  },
  agents: LOCAL_AGENTS.map((agent) => ({ agent, added: false })),
  clients: [],
};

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
  if (!added) {
    return "Not added";
  }
  return postsAs === undefined
    ? `Added · restart ${clientLabelOf(agent)} to connect`
    : `Posts as ${postsAs}`;
};

const clientOf = (change: LocalMcpChange) => change.set?.agent ?? change.forget;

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
  const loading = status.isPending;
  const running = view.running && !status.isError;
  const nameOf = (identityId: string) =>
    identities.find((identity) => identity.id === identityId)?.name ??
    "a removed identity";
  const postsAs = (client: string) =>
    view.clients.find((remembered) => remembered.client === client);
  const failed = (client: string) =>
    change.isError &&
    change.variables !== undefined &&
    clientOf(change.variables) === client;
  const action = (label: string, next: LocalMcpChange, hidden = false) => (
    <Button
      className={cn("min-w-18", hidden && "invisible")}
      disabled={change.isPending}
      onClick={() => change.mutate(next)}
      size="mail-sm"
      variant="outline"
    >
      {label}
    </Button>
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
              <Badge.Dot tone={running ? "ok" : "warning"} />
              {running ? "Enabled" : "Unavailable"}
            </Badge>
          </SettingsLane>
        </SkeletonScope>
      </List.Row>
      {view.agents.map(({ agent, added }) => {
        const remembered = postsAs(agent);
        return (
          <LocalMcpRow
            actions={
              <>
                {action("Change", { forget: agent }, remembered === undefined)}
                {action(added ? "Remove" : "Add", {
                  set: { agent, added: !added },
                })}
              </>
            }
            failed={failed(agent)}
            key={agent}
            loading={loading}
            mark={<AgentMark harness={MARKS[agent]} size={20} />}
            note={noteOf(
              agent,
              added,
              remembered && nameOf(remembered.identityId)
            )}
            title={clientLabelOf(agent)}
          />
        );
      })}
      {view.clients
        .filter(({ client }) => !isLocalAgent(client))
        .map(({ client, identityId }) => (
          <LocalMcpRow
            actions={action("Change", { forget: client })}
            failed={failed(client)}
            key={client}
            mark={<OtherAgentMark />}
            note={`Posts as ${nameOf(identityId)}`}
            title={clientLabelOf(client)}
          />
        ))}
      <OtherAgentsRow cli={view.cli} loading={loading} />
    </SettingsCard>
  );
}
