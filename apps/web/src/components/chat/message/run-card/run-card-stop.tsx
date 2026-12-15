import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { Button } from "@avazal/ui/components/buttons/button";
import { useRunActions } from "@/agents/use-run-actions";

export function RunCardStop({ run }: { readonly run: AgentRunId }) {
  const { cancel } = useRunActions(run);
  return (
    <Button
      className="relative z-10 text-ink-muted"
      onClick={() => {
        cancel().catch(() => undefined);
      }}
      size="compact-xs"
      type="button"
      variant="ghost"
    >
      Stop
    </Button>
  );
}
