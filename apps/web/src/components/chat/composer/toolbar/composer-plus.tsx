import { cn } from "@avazal/ui/lib/utils";
import { useComposer } from "@/components/chat/composer/frame/composer-context";
import { ComposerPlusIcon } from "@/components/chat/composer/frame/composer-icons";
import { COMPOSER_TOOL_BASE } from "@/components/chat/composer/toolbar/composer-tool";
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
            COMPOSER_TOOL_BASE,
            "rounded-full bg-chip shadow-line hover:bg-alpha-8 active:bg-foreground/15"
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
