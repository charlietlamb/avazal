import { DOCS_URL } from "@avazal/schema/public/docs";
import { API_PATH, MCP_PATH } from "@avazal/schema/public/endpoints";
import { CopyButton } from "@avazal/ui/components/buttons/copy-button";
import { List } from "@avazal/ui/components/list/list";
import { SettingsFrame } from "@avazal/ui/components/settings-frame/settings-frame";
import { ArrowSquareOutIcon } from "@phosphor-icons/react";
import { useRouter } from "@tanstack/react-router";
import { SettingsLane } from "@/components/settings/layout/settings-lane";

const ENDPOINTS = [
  {
    title: "MCP server",
    path: MCP_PATH,
  },
  {
    title: "RPC API",
    path: API_PATH,
  },
] as const;

export function AgentDocsCard() {
  const { origin } = useRouter();
  return (
    <SettingsFrame.Card title="Connect an agent">
      {ENDPOINTS.map(({ path, title }) => (
        <List.Row key={path}>
          <List.Content>
            <List.Title>{title}</List.Title>
            <List.Description>
              <code className="font-mono">{`${origin}${path}`}</code>
            </List.Description>
          </List.Content>
          <SettingsLane kind="action">
            <CopyButton
              label={`Copy ${title} URL`}
              value={`${origin}${path}`}
            />
          </SettingsLane>
        </List.Row>
      ))}
      <List.Row>
        <List.Content>
          <List.Title>Docs</List.Title>
        </List.Content>
        <SettingsLane kind="action">
          <a
            className="inline-flex items-center gap-1 font-medium text-ink-secondary text-label hover:text-ink"
            href={DOCS_URL}
            rel="noopener"
            target="_blank"
          >
            Open
            <ArrowSquareOutIcon className="size-3" />
          </a>
        </SettingsLane>
      </List.Row>
    </SettingsFrame.Card>
  );
}
