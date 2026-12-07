import type { CreatedAgentKey } from "@avazal/schema/agents/agent-keys";
import { operationPath } from "@avazal/schema/public/endpoints";
import { bearer, remoteMcpConfig } from "@avazal/schema/public/mcp-config";
import { CopyButton } from "@avazal/ui/components/buttons/copy-button";
import { CodeBlock } from "@avazal/ui/components/code/code-block";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { useRouter } from "@tanstack/react-router";

export function CreatedKeyView({
  created,
  onDone,
}: {
  readonly created: CreatedAgentKey;
  readonly onDone: () => void;
}) {
  const { origin } = useRouter();
  return (
    <>
      <div className="flex items-center gap-2 rounded-lg border bg-raised px-3 py-2">
        <code
          className="min-w-0 flex-1 truncate font-mono text-ink text-label"
          data-design="agent-key-secret"
        >
          {created.secret}
        </code>
        <CopyButton label="Copy key" value={created.secret} />
      </div>
      <div className="flex flex-col gap-1.5">
        <p className="font-medium text-ink text-label">Connect over MCP</p>
        <CodeBlock
          code={remoteMcpConfig(origin, created.secret)}
          language="json"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <p className="font-medium text-ink text-label">Or call the API</p>
        <CodeBlock
          code={`curl -X POST ${origin}${operationPath("me.get")} \\\n  -H "Authorization: ${bearer(created.secret)}"`}
          language="bash"
        />
      </div>
      <DialogFooter label="I've copied it" onConfirm={onDone} />
    </>
  );
}
