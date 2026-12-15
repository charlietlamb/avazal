import type { RunView } from "@avazal/schema/agents/runs/run";
import type { Transcript } from "@avazal/schema/agents/runs/transcript";
import { Button } from "@avazal/ui/components/buttons/button";
import { ComposerFrame } from "@avazal/ui/components/composer-frame/composer-frame";
import { useRerun } from "@/agents/use-rerun";

export function RunEnded({
  onEditPrompt,
  onStarted,
  run,
  transcript,
}: {
  readonly onEditPrompt: (prompt: string) => void;
  readonly onStarted: (run: RunView) => void;
  readonly run: RunView;
  readonly transcript: Transcript;
}) {
  const again = useRerun({ onStarted, run, transcript });
  return (
    <ComposerFrame
      className="h-12 flex-row items-center gap-2 rounded-panel pr-2 pl-4"
      data-run-ended=""
    >
      <p className="min-w-0 flex-1 truncate text-ink-faint text-label">
        {again.available
          ? "This run has ended. Start a new run with the same prompt?"
          : "This run has ended."}
      </p>
      {again.available ? (
        <>
          <Button
            onClick={() => onEditPrompt(again.prompt)}
            size="mail-sm"
            variant="line"
          >
            Edit prompt
          </Button>
          <Button
            disabled={again.pending}
            onClick={again.rerun}
            size="mail-sm"
            variant="default"
          >
            Run again
          </Button>
        </>
      ) : null}
    </ComposerFrame>
  );
}
