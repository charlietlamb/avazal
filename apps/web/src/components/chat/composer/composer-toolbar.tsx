import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import type { Composer } from "@/chat/composer/use-composer";
import { DotsIcon, EmojiIcon, MentionIcon } from "@/components/chat/chat-icons";
import { ComposerPlusIcon } from "@/components/chat/composer/composer-icons";
import { COMPOSER_TOOL } from "@/components/chat/composer/composer-styles";
import { PlusMenu } from "@/components/chat/composer/plus-menu";

export function ComposerToolbar({
  composer,
  trailing,
  withPlus,
}: {
  readonly composer: Composer;
  readonly trailing: ReactNode;
  readonly withPlus: boolean;
}) {
  const { dispatch, editor, state } = composer;
  const setMenu = (open: boolean) =>
    dispatch({ type: "menu", menu: open ? "plus" : "none" });
  return (
    <div className="flex h-7 shrink-0 items-center gap-0.5 pl-2">
      {withPlus ? (
        <PlusMenu
          onOpenChange={setMenu}
          onSnippet={() => dispatch({ type: "dialog", dialog: "snippet" })}
          onUpload={() => composer.fileInput.current?.click()}
          open={state.menu === "plus"}
          trigger={
            <button
              aria-label="Attach"
              className={`flex size-6 shrink-0 items-center justify-center rounded-full bg-chip text-ink-muted outline-none transition-colors hover:bg-alpha-8 hover:text-ink-secondary ${FOCUS_RING} aria-expanded:bg-alpha-8 aria-expanded:text-ink-secondary`}
              onMouseDown={(event) => event.preventDefault()}
              type="button"
            >
              <ComposerPlusIcon strokeWidth="1.5" />
            </button>
          }
        />
      ) : null}
      <button
        aria-label="Formatting"
        aria-pressed={state.formatting}
        className={cn(COMPOSER_TOOL, "font-medium text-xs underline")}
        onClick={() => dispatch({ type: "formattingToggled" })}
        onMouseDown={(event) => event.preventDefault()}
        type="button"
      >
        Aa
      </button>
      <button
        aria-label="Emoji"
        className={COMPOSER_TOOL}
        onClick={() => editor.insertTrigger(":")}
        onMouseDown={(event) => event.preventDefault()}
        type="button"
      >
        <EmojiIcon />
      </button>
      <button
        aria-label="Mention someone"
        className={COMPOSER_TOOL}
        onClick={() => editor.insertTrigger("@")}
        onMouseDown={(event) => event.preventDefault()}
        type="button"
      >
        <MentionIcon />
      </button>
      {withPlus ? (
        <button
          aria-label="More"
          className={COMPOSER_TOOL}
          onClick={() => setMenu(true)}
          onMouseDown={(event) => event.preventDefault()}
          type="button"
        >
          <DotsIcon />
        </button>
      ) : null}
      <span className="flex-1" />
      {trailing}
    </div>
  );
}
