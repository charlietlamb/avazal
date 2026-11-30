import type { CliCommand } from "@avazal/schema/desktop/local-mcp";
import { Button } from "@avazal/ui/components/buttons/button";
import { CodeBlock } from "@avazal/ui/components/code/code-block";
import {
  Disclosure,
  DisclosurePanel,
  DisclosureTrigger,
} from "@avazal/ui/components/disclosure";
import { LocalMcpRow } from "@/components/settings/agents/local-mcp-row";
import { OtherAgentMark } from "@/components/settings/agents/other-agent-mark";

const stdioConfig = ({ command, args }: CliCommand) =>
  [
    "{",
    '  "mcpServers": {',
    '    "avazal": {',
    `      "command": ${JSON.stringify(command)},`,
    `      "args": ${JSON.stringify(args)}`,
    "    }",
    "  }",
    "}",
  ].join("\n");

export function OtherAgentsRow({
  cli,
  loading,
}: {
  readonly cli: CliCommand;
  readonly loading: boolean;
}) {
  return (
    <LocalMcpRow
      actions={
        <DisclosureTrigger render={<Button size="mail-sm" variant="outline" />}>
          <span className="group-data-panel-open/disclosure:hidden">
            Show config
          </span>
          <span className="hidden group-data-panel-open/disclosure:inline">
            Hide config
          </span>
        </DisclosureTrigger>
      }
      loading={loading}
      mark={<OtherAgentMark />}
      note="Add Avazal to any agent’s MCP config"
      render={<Disclosure render={<li />} />}
      title="Other agents"
    >
      <DisclosurePanel className="basis-full">
        <CodeBlock code={stdioConfig(cli)} language="json" />
      </DisclosurePanel>
    </LocalMcpRow>
  );
}
