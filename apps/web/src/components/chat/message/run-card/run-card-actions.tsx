import { askingNow } from "@avazal/schema/agents/runs/describe";
import type { RunView } from "@avazal/schema/agents/runs/run";
import type { Transcript } from "@avazal/schema/agents/runs/transcript";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { Link } from "@tanstack/react-router";
import { RunCardAnswers } from "@/components/chat/message/run-card/run-card-answers";
import { RunCardStop } from "@/components/chat/message/run-card/run-card-stop";
import { useRunLinkClick } from "@/objects/runs/use-run-link-click";

export function RunCardActions({
  label,
  run,
  transcript,
}: {
  readonly label: string;
  readonly run: RunView;
  readonly transcript: Transcript | undefined;
}) {
  const openRun = useRunLinkClick(run.id);
  const question = transcript === undefined ? undefined : askingNow(transcript);
  return (
    <>
      {question === undefined || transcript === undefined ? null : (
        <RunCardAnswers question={question} run={run} transcript={transcript} />
      )}
      <RunCardStop run={run.id} />
      <Link
        className={buttonVariants({
          variant: question === undefined ? "soft" : "ghost",
          size: "compact-xs",
        })}
        {...openRun}
        search={{ run: run.id }}
        to="/w/agents"
      >
        {label}
      </Link>
    </>
  );
}
