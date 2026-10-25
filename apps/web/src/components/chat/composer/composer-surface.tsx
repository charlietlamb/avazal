import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import type { Composer } from "@/chat/composer/use-composer";
import { useComposerDropzone } from "@/chat/composer/use-composer-dropzone";
import { ComposerAttachments } from "@/components/chat/composer/composer-attachments";
import { ComposerEditor } from "@/components/chat/composer/composer-editor";
import {
  ComposerSuggestions,
  optionId,
} from "@/components/chat/composer/composer-suggestions";
import { ComposerToolbar } from "@/components/chat/composer/composer-toolbar";
import { FormattingBar } from "@/components/chat/composer/formatting-bar";
import { DropOverlay } from "@/components/mail/drop-overlay";

export function ComposerSurface({
  above = null,
  className,
  composer,
  extras = null,
  footer = null,
  header = null,
  label,
  placeholder,
  trailing = null,
}: {
  readonly above?: ReactNode;
  readonly className?: string;
  readonly composer: Composer;
  readonly extras?: ReactNode;
  readonly footer?: ReactNode;
  readonly header?: ReactNode;
  readonly label: string;
  readonly placeholder: string;
  readonly trailing?: ReactNode;
}) {
  const { dispatch, editor, state, suggestions, uploads } = composer;
  const editing = state.mode.kind === "edit";
  const drop = useComposerDropzone(!editing, uploads.attach);
  const autocomplete = state.autocomplete;
  const editorNode = (
    <ComposerEditor
      activeOption={
        autocomplete !== null && suggestions.length > 0
          ? optionId(autocomplete.highlighted)
          : null
      }
      editor={editor}
      empty={state.empty}
      label={label}
      onKeyDown={composer.onKeyDown}
      placeholder={placeholder}
    />
  );
  return (
    <div className={cn("shrink-0", className)}>
      <section
        aria-label={label}
        className="relative"
        data-composer=""
        {...drop.dropzone}
      >
        {above}
        {state.formatting ? (
          <FormattingBar
            formats={editor.formats}
            languageOpen={state.menu === "language"}
            onFormat={editor.format}
            onLanguage={editor.setLanguage}
            onLanguageOpenChange={(open) =>
              dispatch({ type: "menu", menu: open ? "language" : "none" })
            }
          />
        ) : null}
        {autocomplete === null ? null : (
          <ComposerSuggestions
            highlighted={autocomplete.highlighted}
            onChoose={editor.choose}
            onHighlight={(index) => dispatch({ type: "highlighted", index })}
            suggestions={suggestions}
            trigger={autocomplete.trigger}
          />
        )}
        {footer === null ? (
          <div
            className={cn(
              "flex flex-col rounded-lg bg-raised ring-1 ring-inset transition-[box-shadow] duration-150",
              state.focused ? "ring-edge" : "ring-border"
            )}
          >
            {header}
            <div className="flex flex-col gap-1 px-1.5 pt-2.5 pb-1.5">
              {state.attachments.length === 0 ? null : (
                <ComposerAttachments
                  attachments={state.attachments}
                  onRemove={uploads.remove}
                  onRetry={uploads.retry}
                />
              )}
              {editorNode}
              <ComposerToolbar
                composer={composer}
                trailing={trailing}
                withPlus={!editing}
              />
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <div
              className={cn(
                "rounded-lg bg-alpha-4 px-0.5 py-2 ring-1 ring-inset transition-[box-shadow] duration-150",
                state.focused ? "ring-edge" : "ring-border"
              )}
            >
              {editorNode}
            </div>
            {footer}
          </div>
        )}
        {extras === null ? null : <div className="pt-2.5">{extras}</div>}
        {drop.dragging ? <DropOverlay /> : null}
        <input
          className="hidden"
          multiple
          onChange={(event) => {
            uploads.attach([...(event.target.files ?? [])]);
            event.target.value = "";
            editor.focus();
          }}
          ref={composer.fileInput}
          tabIndex={-1}
          type="file"
        />
      </section>
    </div>
  );
}
