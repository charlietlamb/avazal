import { askingNow } from "@avazal/schema/agents/runs/describe";
import type { RunView } from "@avazal/schema/agents/runs/run";
import type { Transcript } from "@avazal/schema/agents/runs/transcript";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { useRunActions } from "@/agents/use-run-actions";
import { RunCardAnswers } from "@/components/chat/message/run-card/run-card-answers";
import { useRunLinkClick } from "@/objects/runs/use-run-link-click";

const ACTION = "compact-xs";

export function RunCardActions({
  label = "Open run",
  run,
  transcript,
}: {
  readonly label?: string;
  readonly run: RunView;
  readonly transcript: Transcript | undefined;
}) {
  const { cancel } = useRunActions(run.id);
  const openRun = useRunLinkClick(run.id);
  const question = transcript === undefined ? undefined : askingNow(transcript);
  return (
    <>
      {question === undefined || transcript === undefined ? null : (
        <RunCardAnswers question={question} run={run} transcript={transcript} />
      )}
      <button
        className={cn(
          buttonVariants({ variant: "ghost", size: ACTION }),
          "text-ink-muted"
        )}
        onClick={() => {
          cancel().catch(() => undefined);
        }}
        type="button"
      >
        Stop
      </button>
      <Link
        className={buttonVariants({
          variant: question === undefined ? "soft" : "ghost",
          size: ACTION,
        })}
        {...openRun}
        search={{ run: run.id }}
        to="/agents"
      >
        {label}
      </Link>
    </>
  );
}
