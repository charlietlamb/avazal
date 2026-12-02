import type { NewRun } from "@/agents/use-new-run";
import type { RunCaptains } from "@/agents/use-run-captains";
import { NewRunCaptain } from "@/components/agents/new-run/new-run-captain";
import { ComposerAgentPicks } from "@/components/chat/composer/agent/composer-agent-picks";
import { ComposeField } from "@/components/mail/compose/compose-field";

const LABEL = "w-18 shrink-0 font-medium text-ink-secondary text-xs";

export function NewRunSetup({
  agent,
  captains,
  form,
}: {
  readonly agent: NewRun["agent"];
  readonly captains: RunCaptains;
  readonly form: NewRun["form"];
}) {
  return (
    <>
      <ComposeField className="px-4">
        <span className={LABEL}>Agent</span>
        <ComposerAgentPicks agent={agent} />
      </ComposeField>
      {captains.available ? (
        <ComposeField className="px-4">
          <span className={LABEL}>Captain</span>
          <NewRunCaptain agent={agent} captains={captains} form={form} />
        </ComposeField>
      ) : null}
    </>
  );
}
