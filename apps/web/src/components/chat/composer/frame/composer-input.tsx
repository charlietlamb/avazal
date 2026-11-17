import { cn } from "@avazal/ui/lib/utils";
import { useComposer } from "@/components/chat/composer/frame/composer-context";
import {
  optionId,
  SUGGESTIONS_ID,
} from "@/components/chat/composer/suggestions/composer-suggestions";

const TOKENS =
  "[&_[data-token]_img]:inline-block [&_[data-token]_img]:size-4 [&_[data-token]_img]:align-text-bottom";

const BLOCKS =
  "[&_a]:text-ink [&_a]:underline [&_a]:decoration-ink-faint [&_a]:underline-offset-2 [&_b]:font-semibold [&_b]:text-ink [&_blockquote]:border-edge [&_blockquote]:border-l-2 [&_blockquote]:pl-2.5 [&_blockquote]:text-ink-muted [&_code]:code-inline [&_ol]:list-decimal [&_ol]:pl-5 [&_pre]:my-0.5 [&_pre]:code-block [&_ul]:list-disc [&_ul]:pl-5";

const NESTED_LISTS =
  "[&_[data-indent='1']]:pl-10 [&_[data-indent='2']]:pl-15 [&_[data-indent='3']]:pl-20 [&_ol[data-indent='1']]:list-[lower-alpha] [&_ol[data-indent='2']]:list-[lower-roman] [&_ul[data-indent='1']]:list-[circle] [&_ul[data-indent='2']]:list-[square] [&_ol_ol]:list-[lower-alpha] [&_ol_ol_ol]:list-[lower-roman] [&_ul_ul]:list-[circle] [&_ul_ul_ul]:list-[square]";

export function ComposerInput({ className }: { readonly className?: string }) {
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
    <div className="relative px-2">
      {state.empty ? (
        <span
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-x-2 top-0 truncate text-ink-subtle text-sm",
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
          NESTED_LISTS,
          className
        )}
        contentEditable
        data-primary-input=""
        ref={ref}
        spellCheck
        suppressContentEditableWarning
      />
    </div>
  );
}
