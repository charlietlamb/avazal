import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { useRunActions } from "@/agents/use-run-actions";

export function RunCardStop({ run }: { readonly run: AgentRunId }) {
  const { cancel } = useRunActions(run);
  return (
    <button
      className={cn(
        buttonVariants({ variant: "ghost", size: "compact-xs" }),
        "relative z-10 text-ink-muted"
      )}
      onClick={() => {
        cancel().catch(() => undefined);
      }}
      type="button"
    >
      Stop
    </button>
  );
}
