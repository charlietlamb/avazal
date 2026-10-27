import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { FLOATING_SURFACE } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { useForm } from "@tanstack/react-form";
import { type ReactNode, useRef, useState } from "react";
import type { FormatCommand } from "@/chat/composer/editor-commands";
import type { Formats } from "@/chat/composer/editor-dom";
import { CodeLanguageMenu } from "@/components/chat/composer/code-language-menu";
import {
  BulletListIcon,
  CodeBlockIcon,
  CodeIcon,
  LinkChainIcon,
  OrderedListIcon,
  QuoteIcon,
} from "@/components/chat/composer/composer-icons";

const BUTTON = `flex size-7 shrink-0 items-center justify-center rounded-item text-ink-secondary text-label leading-4 outline-none transition-colors hover:bg-alpha-4 ${FOCUS_RING} aria-pressed:bg-chip aria-pressed:text-ink [&_svg]:text-icon aria-pressed:[&_svg]:text-ink`;

function Divider() {
  return <span className="h-4 w-hairline shrink-0 bg-ring-line" />;
}

function Tool({
  active,
  children,
  label,
  onPress,
}: {
  readonly active: boolean;
  readonly children: ReactNode;
  readonly label: string;
  readonly onPress: () => void;
}) {
  return (
    <button
      aria-label={label}
      aria-pressed={active}
      className={BUTTON}
      onClick={onPress}
      onMouseDown={(event) => event.preventDefault()}
      title={label}
      type="button"
    >
      {children}
    </button>
  );
}

function LinkField({
  onApply,
  onCancel,
}: {
  readonly onApply: (url: string) => void;
  readonly onCancel: () => void;
}) {
  const form = useForm({
    defaultValues: { url: "" },
    onSubmit: ({ value }) => onApply(value.url.trim()),
  });
  return (
    <form
      className="flex h-7 items-center gap-1.5 pr-1 pl-2"
      onSubmit={(event) => {
        event.preventDefault();
        form.handleSubmit();
      }}
    >
      <LinkChainIcon className="shrink-0 text-icon" />
      <form.Field name="url">
        {(field) => (
          <input
            aria-label="Link"
            autoFocus
            className="w-56 bg-transparent text-ink text-label leading-4 outline-none placeholder:text-ink-subtle"
            onBlur={onCancel}
            onChange={(event) => field.handleChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                onCancel();
              }
            }}
            placeholder="Paste a link"
            type="url"
            value={field.state.value}
          />
        )}
      </form.Field>
    </form>
  );
}

const restore = (range: Range | null) => {
  const selection = document.getSelection();
  if (range !== null && selection !== null) {
    selection.removeAllRanges();
    selection.addRange(range);
  }
};

export function FormattingBar({
  formats,
  languageOpen,
  onFormat,
  onLanguage,
  onLanguageOpenChange,
}: {
  readonly formats: Formats;
  readonly languageOpen: boolean;
  readonly onFormat: (command: FormatCommand, url?: string) => void;
  readonly onLanguage: (language: string | null) => void;
  readonly onLanguageOpenChange: (open: boolean) => void;
}) {
  const [linking, setLinking] = useState(false);
  const saved = useRef<Range | null>(null);
  const on = (format: FormatCommand) => formats.active.has(format);
  const tool = (command: FormatCommand, label: string, face: ReactNode) => (
    <Tool active={on(command)} label={label} onPress={() => onFormat(command)}>
      {face}
    </Tool>
  );
  return (
    <div
      aria-label="Formatting"
      className={cn(
        FLOATING_SURFACE,
        "absolute bottom-full left-0 z-20 mb-1.5 flex w-fit items-center gap-0.5 rounded-md p-0.5"
      )}
      role="toolbar"
    >
      {linking ? (
        <LinkField
          onApply={(url) => {
            restore(saved.current);
            setLinking(false);
            onFormat("link", url);
          }}
          onCancel={() => {
            restore(saved.current);
            setLinking(false);
          }}
        />
      ) : (
        <>
          {tool("bold", "Bold", <span className="font-bold">B</span>)}
          {tool("italic", "Italic", <span className="italic">I</span>)}
          {tool("underline", "Underline", <span className="underline">U</span>)}
          {tool(
            "strike",
            "Strikethrough",
            <span className="line-through">S</span>
          )}
          <Divider />
          <Tool
            active={on("link")}
            label="Link"
            onPress={() => {
              if (on("link")) {
                onFormat("link");
                return;
              }
              const selection = document.getSelection();
              saved.current =
                selection !== null && selection.rangeCount > 0
                  ? selection.getRangeAt(0).cloneRange()
                  : null;
              setLinking(true);
            }}
          >
            <LinkChainIcon />
          </Tool>
          {tool("bullet", "Bulleted list", <BulletListIcon />)}
          {tool("ordered", "Numbered list", <OrderedListIcon />)}
          {tool("quote", "Quote", <QuoteIcon />)}
          <Divider />
          {tool("code", "Code", <CodeIcon />)}
          {on("codeBlock") ? (
            <CodeLanguageMenu
              language={formats.language}
              onOpenChange={onLanguageOpenChange}
              onPick={onLanguage}
              open={languageOpen}
            />
          ) : (
            tool("codeBlock", "Code block", <CodeBlockIcon />)
          )}
        </>
      )}
    </div>
  );
}
