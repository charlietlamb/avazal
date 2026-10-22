import { Button } from "@avazal/ui/components/button";
import { PaneIcon } from "@/components/mail/nav-icons";
import { useMailUiDispatch, useMailUiSelect } from "@/mail/use-mail-ui";

export function PaneToggle() {
  const open = useMailUiSelect((state) => state.paneOpen);
  const dispatch = useMailUiDispatch();
  return (
    <Button
      aria-label="Side pane"
      aria-pressed={open}
      className="text-icon"
      onClick={() => dispatch({ type: "togglePane" })}
      size="mail-icon"
      variant="ghost"
    >
      <PaneIcon />
    </Button>
  );
}
