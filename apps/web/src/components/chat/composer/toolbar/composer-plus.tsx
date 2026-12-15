import { useComposer } from "@/components/chat/composer/frame/composer-context";
import { ComposerPlusIcon } from "@/components/chat/composer/frame/composer-icons";
import { ComposerTool } from "@/components/chat/composer/toolbar/composer-tool";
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
        <ComposerTool aria-label="Attach" variant="attach">
          <ComposerPlusIcon />
        </ComposerTool>
      }
    />
  );
}
