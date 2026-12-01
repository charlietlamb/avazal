import { cn } from "@avazal/ui/lib/utils";
import { optionIdIn } from "@/components/chat/composer/suggestions/suggestion-panel";
import { PromptSuggestions } from "@/components/prompt/prompt-suggestions";
import type { PromptInputEngine } from "@/prompt/use-prompt-input";

export function PromptInput({
  className,
  prompt,
}: {
  readonly className?: string;
  readonly prompt: PromptInputEngine;
}) {
  const { actions, meta, state } = prompt;
  const { ref, ...handlers } = meta.editor;
  const active =
    state.autocomplete !== null && state.suggestions.length > 0
      ? optionIdIn(meta.listId, state.autocomplete.highlighted)
      : undefined;
  return (
    <div className="relative min-w-0 flex-1">
      {state.value.text === "" ? (
        <span
          aria-hidden
          className={cn(
            className,
            "pointer-events-none absolute inset-0 truncate text-ink-faint"
          )}
        >
          {meta.placeholder}
        </span>
      ) : null}
      {/* biome-ignore lint/a11y/useSemanticElements: inline reference tokens need a contenteditable, which a textarea can't hold. */}
      <div
        {...handlers}
        aria-activedescendant={active}
        aria-autocomplete="list"
        aria-controls={active === undefined ? undefined : meta.listId}
        aria-label={meta.label}
        aria-multiline
        className={cn(
          "max-h-40 overflow-y-auto whitespace-pre-wrap break-words text-ink caret-ink outline-none",
          className
        )}
        contentEditable
        data-prompt-input=""
        onClick={actions.openTime}
        onKeyDown={actions.keyDown}
        ref={ref}
        role="textbox"
        spellCheck
        suppressContentEditableWarning
        tabIndex={0}
      />
      <PromptSuggestions prompt={prompt} />
    </div>
  );
}
