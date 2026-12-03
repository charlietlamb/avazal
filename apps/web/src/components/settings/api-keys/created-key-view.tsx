import type { CreatedAgentKey } from "@avazal/schema/agents/agent-keys";
import { operationPath } from "@avazal/schema/public/endpoints";
import { bearer, remoteMcpConfig } from "@avazal/schema/public/mcp-config";
import { Button } from "@avazal/ui/components/buttons/button";
import { CopyButton } from "@avazal/ui/components/buttons/copy-button";
import { CodeBlock } from "@avazal/ui/components/code/code-block";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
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
      <DialogFrame.Header>
        <DialogFrame.Heading>
          <DialogFrame.Title>Copy your new key</DialogFrame.Title>
          <DialogFrame.Description>
            This is the only time you'll see it. Store it somewhere safe.
          </DialogFrame.Description>
        </DialogFrame.Heading>
      </DialogFrame.Header>
      <div className="flex items-center gap-2 rounded-lg border bg-raised px-3 py-2">
        <code
          className="min-w-0 flex-1 truncate font-mono text-[13px] text-ink"
          data-design="agent-key-secret"
        >
          {created.secret}
        </code>
        <CopyButton label="Copy key" value={created.secret} />
      </div>
      <div className="flex flex-col gap-1.5">
        <p className="font-medium text-[13px] text-ink">Connect over MCP</p>
        <CodeBlock
          code={remoteMcpConfig(origin, created.secret)}
          language="json"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <p className="font-medium text-[13px] text-ink">Or call the API</p>
        <CodeBlock
          code={`curl -X POST ${origin}${operationPath("me.get")} \\\n  -H "Authorization: ${bearer(created.secret)}"`}
          language="bash"
        />
      </div>
      <footer className="flex justify-end">
        <Button
          className="h-7.5 px-3"
          onClick={onDone}
          size="mail"
          variant="brand"
        >
          I've copied it
        </Button>
      </footer>
    </>
  );
}
