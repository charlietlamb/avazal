import { cn } from "@avazal/ui/lib/utils";
import type { KeyboardEvent } from "react";
import type { ComposerEditor as Editor } from "@/chat/composer/use-composer-editor";
import { SUGGESTIONS_ID } from "@/components/chat/composer/composer-suggestions";

const TOKENS =
  "[&_[data-token]]:font-medium [&_[data-token=Broadcast]]:text-brand-text [&_[data-token=ConversationMention]]:text-brand-text [&_[data-token=GroupMention]]:text-brand-text [&_[data-token=MemberMention]]:text-brand-text [&_[data-token]_img]:inline-block [&_[data-token]_img]:size-4 [&_[data-token]_img]:align-text-bottom";

const BLOCKS =
  "[&_a]:text-brand-text [&_a]:underline [&_a]:underline-offset-2 [&_b]:font-semibold [&_b]:text-ink [&_blockquote]:border-edge [&_blockquote]:border-l-2 [&_blockquote]:pl-2.5 [&_blockquote]:text-ink-secondary [&_code]:rounded-xs [&_code]:bg-chip [&_code]:px-1 [&_code]:py-px [&_code]:font-mono [&_code]:text-ink-secondary [&_code]:text-xs [&_ol]:list-decimal [&_ol]:pl-4.5 [&_pre]:my-0.5 [&_pre]:whitespace-pre-wrap [&_pre]:rounded-control [&_pre]:bg-panel [&_pre]:px-3 [&_pre]:py-2 [&_pre]:font-mono [&_pre]:text-ink-secondary [&_pre]:text-xs [&_pre]:leading-4.5 [&_pre]:ring-1 [&_pre]:ring-border [&_pre]:ring-inset [&_ul]:list-disc [&_ul]:pl-4.5";

export function ComposerEditor({
  activeOption,
  editor,
  empty,
  label,
  onKeyDown,
  placeholder,
}: {
  readonly activeOption: string | null;
  readonly editor: Editor;
  readonly empty: boolean;
  readonly label: string;
  readonly onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
  readonly placeholder: string;
}) {
  const textbox = {
    role: "textbox",
    tabIndex: 0,
    "aria-multiline": true,
    "aria-activedescendant": activeOption ?? undefined,
    "aria-autocomplete": "list",
    "aria-controls": activeOption === null ? undefined : SUGGESTIONS_ID,
    "aria-label": label,
    onBlur: editor.handlers.onBlur,
    onFocus: editor.handlers.onFocus,
    onInput: editor.handlers.onInput,
    onKeyDown,
    onPaste: editor.handlers.onPaste,
  } as const;
  return (
    <div className="relative px-2">
      {empty ? (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-2 top-0 truncate text-ink-subtle text-label"
        >
          {placeholder}
        </span>
      ) : null}
      <div
        {...textbox}
        className={cn(
          "max-h-60 min-h-5 overflow-y-auto whitespace-pre-wrap break-words text-ink text-label caret-caret outline-none",
          TOKENS,
          BLOCKS
        )}
        contentEditable
        ref={editor.ref}
        spellCheck
        suppressContentEditableWarning
      />
    </div>
  );
}
