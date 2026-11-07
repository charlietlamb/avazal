import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { PaneGlyph } from "@/components/tabs/tab-icons";
import { useMailUiDispatch, useMailUiSelect } from "@/mail/state/use-mail-ui";

export function PaneToggle() {
  const open = useMailUiSelect((state) => state.paneOpen);
  const dispatch = useMailUiDispatch();
  return (
    <IconButton
      aria-label="Side pane"
      aria-pressed={open}
      look="titlebar"
      onClick={() => dispatch({ type: "togglePane" })}
    >
      <PaneGlyph className="size-3.75" />
    </IconButton>
  );
}
