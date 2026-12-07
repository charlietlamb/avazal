import type { ReportRoute } from "@avazal/schema/ambient/triggers/trigger";
import { Button } from "@avazal/ui/components/buttons/button";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { validateChatSearch } from "@/chat/search/chat-search";
import {
  draftConversation,
  fixLine,
  type RunEntry,
} from "@/triggers/trigger-runs";
import { useRetryRun } from "@/triggers/triggers-queries";

export function RunFix({
  className,
  editable,
  entry,
  retryVariant = "default",
  routes,
}: {
  readonly className?: string;
  readonly editable: boolean;
  readonly entry: RunEntry;
  readonly retryVariant?: "default" | "line";
  readonly routes: readonly ReportRoute[];
}) {
  const retry = useRetryRun();
  const { fix, run } = entry;
  if (fix === null || run === null) {
    return null;
  }
  const draft = draftConversation(routes, run);
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-1.5 text-ink-body text-label leading-4",
        className
      )}
      data-design="run-fix"
    >
      <span>{fixLine(fix)}</span>
      {editable && fix.retryable ? (
        <Button
          className={cn(
            "ml-1 font-medium",
            retryVariant === "line" &&
              "bg-panel text-ink dark:bg-transparent dark:hover:bg-selected"
          )}
          disabled={retry.isPending}
          onClick={() => retry.mutate(run.id)}
          size="mail-sm"
          variant={retryVariant}
        >
          {retry.isPending ? "Retrying…" : "Retry"}
        </Button>
      ) : null}
      {draft === null ? null : (
        <Link
          className={cn(
            buttonVariants({ size: "mail-sm", variant: "ghost" }),
            "px-1.5 font-medium text-ink-body"
          )}
          search={validateChatSearch({ conversation: draft })}
          to="/w/chat"
        >
          Open draft
        </Link>
      )}
      {retry.isError ? (
        <span className="text-destructive">Couldn’t retry. Try again.</span>
      ) : null}
    </div>
  );
}
