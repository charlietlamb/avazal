import type { RunView } from "@avazal/schema/agents/runs/run";
import type {
  QuestionPart,
  Transcript,
} from "@avazal/schema/agents/runs/transcript";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { clearSteered, markSteered } from "@/agents/use-live-transcript";
import { useRunActions } from "@/agents/use-run-actions";

const SHOWN = 3;

export function RunCardAnswers({
  question,
  run,
  transcript,
}: {
  readonly question: QuestionPart;
  readonly run: RunView;
  readonly transcript: Transcript;
}) {
  const { answer } = useRunActions(run.id);
  const choose = (label: string) => {
    markSteered(run.id, transcript.lastSeq);
    answer(question.id, label).catch(() => clearSteered(run.id));
  };
  return (
    <span className="relative z-10 mr-auto flex min-w-0 items-center gap-1">
      {question.options.slice(0, SHOWN).map((option, index) => (
        <button
          className={cn(
            buttonVariants({ variant: "soft", size: "compact-xs" }),
            "min-w-0"
          )}
          data-run-answer=""
          key={option.label}
          onClick={() => choose(option.label)}
          type="button"
        >
          <span className="text-ink-faint tabular-nums">{index + 1}</span>
          <span className="truncate">{option.label}</span>
        </button>
      ))}
    </span>
  );
}
