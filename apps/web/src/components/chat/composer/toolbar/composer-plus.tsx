import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { useComposer } from "@/components/chat/composer/frame/composer-context";
import { ComposerPlusIcon } from "@/components/chat/composer/frame/composer-icons";
import { PlusMenu } from "@/components/chat/composer/toolbar/plus-menu";

export function ComposerPlus() {
  const { actions, state } = useComposer();
  return (
    <PlusMenu
      onOpenChange={(open) => actions.openMenu(open ? "plus" : "none")}
      onSnippet={() => actions.openDialog("snippet")}
      onUpload={actions.browse}
      open={state.menu === "plus"}
      trigger={
        <button
          aria-label="Attach"
          className={cn(
            "flex size-6 shrink-0 items-center justify-center rounded-full bg-chip text-ink-muted outline-none transition-colors hover:bg-alpha-8 hover:text-ink-secondary",
            FOCUS_RING,
            "aria-expanded:bg-alpha-8 aria-expanded:text-ink-secondary"
          )}
          onMouseDown={(event) => event.preventDefault()}
          type="button"
        >
          <ComposerPlusIcon />
        </button>
      }
    />
  );
}
