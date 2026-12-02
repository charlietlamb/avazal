import type { RunView } from "@avazal/schema/agents/runs/run";
import { cn } from "@avazal/ui/lib/utils";
import { useStore } from "@tanstack/react-form";
import { useCallback, useId, useState } from "react";
import { pickerKeyDown } from "@/agents/composer/picker-keys";
import { runPrompt } from "@/agents/run-prompt";
import { type NewRunDraft, useNewRun } from "@/agents/use-new-run";
import type { RunContext } from "@/agents/use-run-context";
import { useComposerDropzone } from "@/chat/composer/attachments/use-composer-dropzone";
import { PROMPT_INPUT } from "@/components/agents/composer/prompt-card";
import { RouteNoticeBar } from "@/components/agents/composer/route-notice-bar";
import { NewRunCaptain } from "@/components/agents/new-run/new-run-captain";
import { NewRunImages } from "@/components/agents/new-run/new-run-images";
import { NewRunMessage } from "@/components/agents/new-run/new-run-message";
import { NewRunReply } from "@/components/agents/new-run/new-run-reply";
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
  draft,
  initialPrompt,
  onStarted,
  submitLabel = "Start",
}: {
  readonly context: RunContext | undefined;
  readonly draft?: NewRunDraft;
  readonly onStarted: (run: RunView) => void;
  readonly initialPrompt?: string;
  readonly submitLabel?: string;
}) {
  const { agent, attach, captains, failure, form, quote, submit, submitting } =
    useNewRun({ context, draft, initialPrompt, onStarted });
  const { dragging, ref: dropRef } = useComposerDropzone(true, attach, false);
  const [prompt, setPrompt] = useState<HTMLTextAreaElement | null>(null);
  const focusOnMount = useCallback((node: HTMLTextAreaElement | null) => {
    setPrompt(node);
    node?.focus();
  }, []);
  const keyDown = pickerKeyDown(agent.binding, submit);
  const picker = useObjectPicker({
    container: () => prompt,
    onPick: (picked) => {
      const textarea = prompt;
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
  const promptId = useId();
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
      ref={dropRef}
    >
      {context === undefined ? null : (
        <NewRunMessage message={context.message} />
      )}
      <form.Field name="prompt">
        {(field) => (
          <textarea
            aria-label="Prompt"
            className={cn(
              PROMPT_INPUT,
              "max-h-80 min-h-20 px-4 pt-3.5 placeholder:text-ink-muted"
            )}
            id={promptId}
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
      <div className="flex min-h-11 items-end gap-1.5 px-2.5 py-2.5">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-1">
          <ComposerAgentPicks agent={agent} />
          {context?.source._tag === "ChatThread" ? (
            <span className="min-w-0 flex-1">
              <NewRunReply
                form={form}
                onToggle={() => requestAnimationFrame(() => prompt?.focus())}
              />
            </span>
          ) : null}
          <NewRunCaptain agent={agent} captains={captains} form={form} />
        </div>
        <SendButton
          keys="enter"
          label={submitLabel}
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
      {dragging ? (
        <ComposerDropOverlay label="Images go to the agent with your prompt" />
      ) : null}
    </form>
  );
}
