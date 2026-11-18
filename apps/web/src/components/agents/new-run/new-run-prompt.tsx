import type { RunView } from "@avazal/schema/agents/runs/run";
import { cn } from "@avazal/ui/lib/utils";
import { useStore } from "@tanstack/react-form";
import { pickerKeyDown } from "@/agents/composer/picker-keys";
import { runPrompt } from "@/agents/run-prompt";
import { useNewRun } from "@/agents/use-new-run";
import type { RunContext } from "@/agents/use-run-context";
import { useComposerDropzone } from "@/chat/composer/attachments/use-composer-dropzone";
import { PROMPT_INPUT } from "@/components/agents/composer/prompt-card";
import { NewRunCaptain } from "@/components/agents/new-run/new-run-captain";
import { NewRunImages } from "@/components/agents/new-run/new-run-images";
import { NewRunMessage } from "@/components/agents/new-run/new-run-message";
import { NewRunReply } from "@/components/agents/new-run/new-run-reply";
import { ComposerAgentSubmit } from "@/components/chat/composer/agent/composer-agent-submit";
import { ComposerDropOverlay } from "@/components/chat/composer/attachments/composer-drop-overlay";

const focusOnMount = (node: HTMLTextAreaElement | null) => node?.focus();

export function NewRunPrompt({
  context,
  onStarted,
}: {
  readonly context: RunContext | undefined;
  readonly onStarted: (run: RunView) => void;
}) {
  const { agent, attach, captains, failure, form, quote, submit, submitting } =
    useNewRun({ context, onStarted });
  const drop = useComposerDropzone(true, attach, false);
  const filled = useStore(
    form.store,
    (state) => runPrompt(state.values.prompt, quote) !== ""
  );
  return (
    <form
      className="relative flex flex-col rounded-[inherit]"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      ref={drop.ref}
    >
      {context === undefined ? null : (
        <NewRunMessage message={context.message} />
      )}
      <form.Field name="prompt">
        {(field) => (
          <textarea
            aria-label="Prompt"
            className={cn(PROMPT_INPUT, "max-h-80 min-h-20 px-4 pt-3.5")}
            id="prompt"
            onBlur={field.handleBlur}
            onChange={(event) => field.handleChange(event.target.value)}
            onKeyDown={pickerKeyDown(agent.binding, submit)}
            onPaste={(event) => {
              const files = [...event.clipboardData.files];
              if (files.length > 0) {
                event.preventDefault();
                attach(files);
              }
            }}
            placeholder={
              context === undefined
                ? "Tell an agent what to do…"
                : "What should the agent do with this?"
            }
            ref={focusOnMount}
            value={field.state.value}
          />
        )}
      </form.Field>
      <NewRunImages form={form} />
      {failure === null ? null : (
        <p className="px-4 pt-2 text-destructive text-xs" role="alert">
          Couldn't start the run. {failure}
        </p>
      )}
      <div className="flex h-11 items-center gap-2 px-2.5">
        <span className="min-w-0 flex-1">
          {context?.source._tag === "ChatThread" ? (
            <NewRunReply form={form} />
          ) : null}
        </span>
        <ComposerAgentSubmit
          agent={agent}
          onSubmit={submit}
          ready={filled && !submitting}
        >
          <NewRunCaptain agent={agent} captains={captains} form={form} />
        </ComposerAgentSubmit>
      </div>
      {drop.dragging ? (
        <ComposerDropOverlay label="Images go to the agent with your prompt" />
      ) : null}
    </form>
  );
}
