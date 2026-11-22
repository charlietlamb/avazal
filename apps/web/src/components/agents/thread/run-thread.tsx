import { waitingLine } from "@avazal/schema/agents/runs/describe";
import type { RunView } from "@avazal/schema/agents/runs/run";
import type { Transcript } from "@avazal/schema/agents/runs/transcript";
import { Button } from "@avazal/ui/components/buttons/button";
import { Divider } from "@avazal/ui/components/divider/divider";
import { ArrowDownIcon } from "@phosphor-icons/react";
import { Fragment, useEffect, useRef, useState } from "react";
import { RunOutcome } from "@/components/agents/thread/run-outcome";
import { ThreadPart } from "@/components/agents/thread/thread-part";

const AWAY_PX = 120;

const useNewFrom = (count: number, away: boolean) => {
  const [newFrom, setNewFrom] = useState<number | null>(null);
  const seen = useRef(count);
  useEffect(() => {
    if (seen.current === count) {
      return;
    }
    const from = seen.current;
    seen.current = count;
    setNewFrom((current) => (away ? (current ?? from) : null));
  }, [count, away]);
  return newFrom;
};

export function RunThread({
  run,
  transcript,
}: {
  readonly run: RunView;
  readonly transcript: Transcript;
}) {
  const log = useRef<HTMLDivElement>(null);
  const [away, setAway] = useState(false);
  const newFrom = useNewFrom(transcript.parts.length, away);
  const waiting = waitingLine(transcript);
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        aria-label="Run thread"
        className="no-scrollbar flex min-h-0 flex-1 flex-col-reverse overflow-y-auto"
        onScroll={(event) => setAway(event.currentTarget.scrollTop < -AWAY_PX)}
        ref={log}
        role="log"
      >
        <div className="mx-auto mb-auto flex w-full max-w-160 flex-col gap-5 px-6 py-6">
          {transcript.parts.map((part, index) => (
            <Fragment key={`${part._tag}:${part.id}`}>
              {index === newFrom ? (
                <Divider className="px-0" data-new-line="" variant="strong">
                  <Divider.Rule />
                  <Divider.Label>New</Divider.Label>
                  <Divider.Rule />
                </Divider>
              ) : null}
              <ThreadPart index={index} parts={transcript.parts} run={run} />
            </Fragment>
          ))}
          <RunOutcome transcript={transcript} />
          {waiting === undefined ? null : (
            <p
              className="agent-shimmer text-xs leading-4.5"
              data-run-waiting=""
            >
              {waiting}
            </p>
          )}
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
