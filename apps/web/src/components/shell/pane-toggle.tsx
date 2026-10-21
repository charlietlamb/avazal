import { Button } from "@avazal/ui/components/button";
import { SidebarSimpleIcon } from "@phosphor-icons/react";
import { useMailUiDispatch, useMailUiSelect } from "@/mail/use-mail-ui";

export function PaneToggle() {
  const open = useMailUiSelect((state) => state.paneOpen);
  const dispatch = useMailUiDispatch();
  return (
    <Button
      aria-label="Side pane"
      aria-pressed={open}
      className="text-icon max-xl:hidden"
      onClick={() => dispatch({ type: "togglePane" })}
      size="mail-icon"
      variant="ghost"
    >
      <SidebarSimpleIcon
        className="-scale-x-100"
        weight={open ? "fill" : "regular"}
      />
    </Button>
  );
}
