import type { RunView } from "@avazal/schema/agents/runs/run";
import type { Transcript } from "@avazal/schema/agents/runs/transcript";
import { Button } from "@avazal/ui/components/buttons/button";
import { ArrowDownIcon } from "@phosphor-icons/react";
import { useRef, useState } from "react";
import { ThreadPart } from "@/components/agents/thread/thread-part";

const AWAY_PX = 120;

export function RunThread({
  run,
  transcript,
}: {
  readonly run: RunView;
  readonly transcript: Transcript;
}) {
  const log = useRef<HTMLDivElement>(null);
  const [away, setAway] = useState(false);
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        aria-label="Run thread"
        className="no-scrollbar flex min-h-0 flex-1 flex-col-reverse overflow-y-auto"
        onScroll={(event) => setAway(event.currentTarget.scrollTop < -AWAY_PX)}
        ref={log}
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
      {away ? (
        <Button
          className="absolute bottom-3 left-1/2 -translate-x-1/2 shadow-sm"
          onClick={() => log.current?.scrollTo({ top: 0, behavior: "smooth" })}
          size="mail-sm"
          variant="outline"
        >
          <ArrowDownIcon />
          Scroll to end
        </Button>
      ) : null}
    </div>
  );
}
