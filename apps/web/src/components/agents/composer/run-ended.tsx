import type { RunView } from "@avazal/schema/agents/runs/run";
import type { Transcript } from "@avazal/schema/agents/runs/transcript";
import { Button } from "@avazal/ui/components/buttons/button";
import { cn } from "@avazal/ui/lib/utils";
import { useRerun } from "@/agents/use-rerun";
import { COMPOSER_CARD } from "@/components/chat/composer/frame/composer-card-class";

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
    <div className="mx-auto w-full max-w-160 shrink-0 px-6 pb-6">
      <div
        className={cn(
          COMPOSER_CARD,
          "h-12 flex-row items-center gap-2 pr-2 pl-4"
        )}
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
      </div>
    </div>
  );
}
