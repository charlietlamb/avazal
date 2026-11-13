import type { RunView } from "@avazal/schema/agents/runs/run";
import type { Transcript } from "@avazal/schema/agents/runs/transcript";
import { ThreadPart } from "@/components/agents/thread/thread-part";

export function RunThread({
  run,
  transcript,
}: {
  readonly run: RunView;
  readonly transcript: Transcript;
}) {
  return (
    <div
      aria-label="Run thread"
      className="no-scrollbar flex min-h-0 flex-1 flex-col-reverse overflow-y-auto"
      role="log"
    >
      <div className="mx-auto mb-auto flex w-full max-w-150 flex-col gap-4 px-4 py-6">
        {transcript.parts.map((part, index) => (
          <ThreadPart
            index={index}
            key={`${part._tag}:${part.id}`}
            parts={transcript.parts}
            run={run}
          />
        ))}
      </div>
    </div>
  );
}
