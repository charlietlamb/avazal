import { Button } from "@avazal/ui/components/button";
import { PaneGlyph } from "@/components/tabs/tab-icons";
import { useMailUiDispatch, useMailUiSelect } from "@/mail/use-mail-ui";

export function PaneToggle() {
  const open = useMailUiSelect((state) => state.paneOpen);
  const dispatch = useMailUiDispatch();
  return (
    <Button
      aria-label="Side pane"
      aria-pressed={open}
      onClick={() => dispatch({ type: "togglePane" })}
      size="icon-sm"
      variant="titlebar"
    >
      <PaneGlyph className="size-3.75" />
    </Button>
  );
}
