import type { RunView } from "@avazal/schema/agents/runs/run";
import { cn } from "@avazal/ui/lib/utils";
import { useStore } from "@tanstack/react-form";
import { useCallback, useRef } from "react";
import { pickerKeyDown } from "@/agents/composer/picker-keys";
import { runPrompt } from "@/agents/run-prompt";
import { useNewRun } from "@/agents/use-new-run";
import type { RunContext } from "@/agents/use-run-context";
import { useComposerDropzone } from "@/chat/composer/attachments/use-composer-dropzone";
import { PROMPT_INPUT } from "@/components/agents/composer/prompt-card";
import { RouteNoticeBar } from "@/components/agents/composer/route-notice-bar";
import { NewRunCaptain } from "@/components/agents/new-run/new-run-captain";
import { NewRunImages } from "@/components/agents/new-run/new-run-images";
import { NewRunMessage } from "@/components/agents/new-run/new-run-message";
import { NewRunReply } from "@/components/agents/new-run/new-run-reply";
import { NewRunSetup } from "@/components/agents/new-run/new-run-setup";
import { ComposerAgentPicks } from "@/components/chat/composer/agent/composer-agent-picks";
import { ComposerDropOverlay } from "@/components/chat/composer/attachments/composer-drop-overlay";
import { SendButton } from "@/components/chat/composer/toolbar/send-button";
import {
  caretText,
  plainObjectText,
  useObjectPicker,
} from "@/objects/object-picker";

export function NewRunPrompt({
  context,
  initialPrompt,
  layout = "compact",
  onStarted,
}: {
  readonly context: RunContext | undefined;
  readonly onStarted: (run: RunView) => void;
  readonly initialPrompt?: string;
  readonly layout?: "compact" | "editor";
}) {
  const { agent, attach, captains, failure, form, quote, submit, submitting } =
    useNewRun({ context, initialPrompt, onStarted });
  const editor = layout === "editor";
  const drop = useComposerDropzone(true, attach, false);
  const prompt = useRef<HTMLTextAreaElement | null>(null);
  const focusOnMount = useCallback((node: HTMLTextAreaElement | null) => {
    prompt.current = node;
    node?.focus();
  }, []);
  const keyDown = pickerKeyDown(agent.binding, submit);
  const picker = useObjectPicker({
    container: () => prompt.current,
    onPick: (picked) => {
      const textarea = prompt.current;
      if (textarea === null) {
        return;
      }
      textarea.setRangeText(
        `${plainObjectText(picked)} `,
        picked.match.start,
        textarea.selectionStart,
        "end"
      );
      form.setFieldValue("prompt", textarea.value);
      form.setFieldValue("mentions", (mentions) => [...mentions, picked]);
    },
  });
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
      {editor ? (
        <>
          <NewRunSetup agent={agent} captains={captains} form={form} />
          <label
            className="px-4 pt-3 font-medium text-ink-secondary text-xs"
            htmlFor="prompt"
          >
            Task
          </label>
        </>
      ) : null}
      <form.Field name="prompt">
        {(field) => (
          <textarea
            aria-describedby={editor ? "run-task-hint" : undefined}
            aria-label={editor ? undefined : "Prompt"}
            className={cn(
              PROMPT_INPUT,
              "max-h-80 px-4",
              editor
                ? "min-h-23 pt-2 pb-3 placeholder:text-ink-muted"
                : "min-h-20 pt-3.5"
            )}
            id="prompt"
            onBlur={field.handleBlur}
            onChange={(event) => {
              field.handleChange(event.target.value);
              picker.track(caretText(event.target));
            }}
            onKeyDown={(event) => {
              if (!picker.onKeyDown(event)) {
                keyDown(event);
              }
            }}
            onPaste={(event) => {
              const files = [...event.clipboardData.files];
              if (files.length > 0) {
                event.preventDefault();
                attach(files);
              }
            }}
            onSelect={(event) => picker.track(caretText(event.currentTarget))}
            placeholder={
              context === undefined
                ? "Describe the task. Paste a link, an error or a screenshot."
                : "What should the agent do with this?"
            }
            ref={focusOnMount}
            value={field.state.value}
          />
        )}
      </form.Field>
      {picker.menu(prompt)}
      <NewRunImages form={form} />
      {failure === null ? null : (
        <p className="px-4 pt-2 text-destructive text-xs" role="alert">
          Couldn't start the run. {failure}
        </p>
      )}
      <div
        className={cn(
          "flex items-center gap-1.5",
          editor
            ? "min-h-12 border-border-subtle border-t-thin py-2 pr-3 pl-4"
            : "h-11 px-2.5"
        )}
      >
        {editor ? (
          <p
            className="min-w-0 flex-1 text-ink-muted text-xs"
            id="run-task-hint"
          >
            Use @ or # to add context
          </p>
        ) : (
          <>
            <ComposerAgentPicks agent={agent} />
            <span className="min-w-0 flex-1">
              {context?.source._tag === "ChatThread" ? (
                <NewRunReply
                  form={form}
                  onToggle={() =>
                    requestAnimationFrame(() => prompt.current?.focus())
                  }
                />
              ) : null}
            </span>
            <NewRunCaptain agent={agent} captains={captains} form={form} />
          </>
        )}
        <SendButton
          keys="enter"
          label={editor ? "Start run" : "Start"}
          onSubmit={submit}
          ready={
            filled &&
            !submitting &&
            agent.state.selected !== undefined &&
            agent.state.notice?._tag !== "Browser"
          }
        />
      </div>
      <RouteNoticeBar agent={agent} />
      {drop.dragging ? (
        <ComposerDropOverlay label="Images go to the agent with your prompt" />
      ) : null}
    </form>
  );
}
