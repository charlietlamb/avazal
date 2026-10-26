import { Button } from "@avazal/ui/components/button";
import { PaneGlyph } from "@/components/tabs/tab-icons";
import { TITLEBAR_BUTTON } from "@/components/tabs/tab-styles";
import { useMailUiDispatch, useMailUiSelect } from "@/mail/use-mail-ui";

export function PaneToggle() {
  const open = useMailUiSelect((state) => state.paneOpen);
  const dispatch = useMailUiDispatch();
  return (
    <Button
      aria-label="Side pane"
      aria-pressed={open}
      className={TITLEBAR_BUTTON}
      onClick={() => dispatch({ type: "togglePane" })}
      size="icon-sm"
      variant="ghost"
    >
      <PaneGlyph className="size-3.75" />
    </Button>
  );
}
