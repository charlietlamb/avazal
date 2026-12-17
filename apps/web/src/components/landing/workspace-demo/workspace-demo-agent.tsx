import { isFinal } from "@avazal/harnesses/schema/run-state";
import { RunComposer } from "@/components/agents/composer/run-composer";
import { RunEnded } from "@/components/agents/composer/run-ended";
import { RunHeader } from "@/components/agents/run-header";
import { RunThread } from "@/components/agents/thread/run-thread";
import type { DemoRun } from "@/components/landing/workspace-demo/workspace-demo-runs";

const noop = () => undefined;

export function WorkspaceDemoAgent({
  data: { run, transcript },
}: {
  readonly data: DemoRun;
}) {
  return (
    <>
      <RunHeader
        onCancel={noop}
        onTogglePane={noop}
        paneOpen={false}
        run={run}
        state={transcript.state}
      />
      <RunThread run={run} transcript={transcript} />
      <div className="mx-auto w-full max-w-160 shrink-0 px-3 pb-3 sm:px-5 sm:pb-5">
        {isFinal(transcript.state) ? (
          <RunEnded
            onEditPrompt={noop}
            onStarted={noop}
            run={run}
            transcript={transcript}
          />
        ) : (
          <RunComposer
            onStop={noop}
            options={["queue", "steer"]}
            run={run}
            state={transcript.state}
          />
        )}
      </div>
    </>
  );
}
