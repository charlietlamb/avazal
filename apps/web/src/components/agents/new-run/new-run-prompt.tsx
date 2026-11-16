import { cn } from "@avazal/ui/lib/utils";
import { useStore } from "@tanstack/react-form";
import { pickerKeyDown } from "@/agents/composer/picker-keys";
import { runPrompt } from "@/agents/run-prompt";
import type { NewRun, RunContext } from "@/agents/use-new-run";
import {
  PROMPT_CARD,
  PROMPT_INPUT,
} from "@/components/agents/composer/prompt-card";
import { NewRunQuote } from "@/components/agents/new-run/new-run-quote";
import { ComposerAgentSubmit } from "@/components/chat/composer/agent/composer-agent-submit";

export function NewRunPrompt({
  context,
  run,
}: {
  readonly context: RunContext | undefined;
  readonly run: NewRun;
}) {
  const { agent, form, submit, submitting } = run;
  const quote = context?.quote ?? "";
  const filled = useStore(
    form.store,
    (state) => runPrompt(state.values.prompt, quote) !== ""
  );
  return (
    <div className={PROMPT_CARD}>
      <form.Field name="prompt">
        {(field) => (
          <textarea
            aria-label="Prompt"
            className={cn(PROMPT_INPUT, "max-h-60 min-h-24")}
            id="prompt"
            onBlur={field.handleBlur}
            onChange={(event) => field.handleChange(event.target.value)}
            onKeyDown={pickerKeyDown(agent.binding, submit)}
            placeholder={
              context === undefined
                ? "Tell the agent what to do…"
                : "What should the agent do with this?"
            }
            value={field.state.value}
          />
        )}
      </form.Field>
      {context === undefined ? null : <NewRunQuote context={context} />}
      <div className="flex h-9 items-center justify-end px-1.5">
        <ComposerAgentSubmit
          agent={agent}
          onSubmit={submit}
          ready={filled && !submitting}
        />
      </div>
    </div>
  );
}
