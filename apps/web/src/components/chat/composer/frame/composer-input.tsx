import { cn } from "@avazal/ui/lib/utils";
import { useComposer } from "@/components/chat/composer/frame/composer-context";
import {
  optionId,
  SUGGESTIONS_ID,
} from "@/components/chat/composer/suggestions/composer-suggestions";

const TOKENS =
  "[&_[data-token]_img]:inline-block [&_[data-token]_img]:size-4 [&_[data-token]_img]:align-text-bottom";

const BLOCKS =
  "[&_a]:text-ink [&_a]:underline [&_a]:decoration-ink-faint [&_a]:underline-offset-2 [&_b]:font-semibold [&_b]:text-ink [&_blockquote]:border-edge [&_blockquote]:border-l-2 [&_blockquote]:pl-2.5 [&_blockquote]:text-ink-muted [&_code]:code-inline [&_pre]:my-0.5 [&_pre]:code-block rich-lists";

export function ComposerInput({
  className,
  primary = true,
}: {
  readonly className?: string;
  readonly primary?: boolean;
}) {
  const { actions, meta, state } = useComposer();
  const { ref, ...handlers } = meta.editor;
  const active =
    state.autocomplete !== null && state.suggestions.length > 0
      ? optionId(state.autocomplete.highlighted)
      : undefined;
  const textbox = {
    ...handlers,
    role: "textbox",
    tabIndex: 0,
    "aria-activedescendant": active,
    "aria-autocomplete": "list",
    "aria-controls": active === undefined ? undefined : SUGGESTIONS_ID,
    "aria-label": meta.label,
    "aria-multiline": true,
    onKeyDown: actions.keyDown,
  } as const;
  return (
    <div className="group/input relative px-2">
      {state.empty ? (
        <span
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-x-2 top-0 truncate text-ink-subtle text-sm group-has-[pre,blockquote,ul,ol]/input:hidden",
            className
          )}
        >
          {state.attachments.length === 0
            ? meta.placeholder
            : "Add a message, if you like"}
        </span>
      ) : null}
      <div
        {...textbox}
        className={cn(
          "max-h-[40vh] min-h-5 overflow-y-auto whitespace-pre-wrap break-words text-ink-body text-sm caret-ink outline-none",
          TOKENS,
          BLOCKS,
          className
        )}
        contentEditable
        data-primary-input={primary ? "" : undefined}
        ref={ref}
        spellCheck
        suppressContentEditableWarning
      />
    </div>
  );
}
