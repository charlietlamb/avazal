import { DOCS_URL } from "@avazal/schema/public/docs";
import { API_PATH, MCP_PATH } from "@avazal/schema/public/endpoints";
import { CopyButton } from "@avazal/ui/components/buttons/copy-button";
import { List } from "@avazal/ui/components/list/list";
import { ArrowSquareOutIcon } from "@phosphor-icons/react";
import { useRouter } from "@tanstack/react-router";
import { SettingsCard } from "@/components/settings/layout/settings-card";
import { SettingsLane } from "@/components/settings/layout/settings-lane";

const ENDPOINTS = [
  {
    title: "MCP server",
    description: "Streamable HTTP. Tools follow the key's scopes.",
    path: MCP_PATH,
  },
  {
    title: "RPC API",
    description: `POST ${API_PATH}/<resource>.<action> with a JSON body.`,
    path: API_PATH,
  },
] as const;

export function AgentDocsCard() {
  const { origin } = useRouter();
  return (
    <SettingsCard title="Connect an agent">
      {ENDPOINTS.map(({ description, path, title }) => (
        <List.Row key={path}>
          <List.Content>
            <List.Title>{title}</List.Title>
            <List.Description>
              <code className="font-mono">{`${origin}${path}`}</code> ·{" "}
              {description}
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
          <List.Description>
            Guides, scopes, MCP setup and every operation.
          </List.Description>
        </List.Content>
        <SettingsLane kind="action">
          <a
            className="inline-flex items-center gap-1 font-medium text-[13px] text-ink-secondary hover:text-ink"
            href={DOCS_URL}
            rel="noopener"
            target="_blank"
          >
            Open
            <ArrowSquareOutIcon className="size-3" />
          </a>
        </SettingsLane>
      </List.Row>
    </SettingsCard>
  );
}
