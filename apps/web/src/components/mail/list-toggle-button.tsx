import { Button } from "@avazal/ui/components/button";
import { cn } from "@avazal/ui/lib/utils";
import { SidebarSimpleIcon } from "@phosphor-icons/react";
import { useMailUiDispatch, useMailUiSelect } from "@/mail/use-mail-ui";

export function ListToggleButton({
  emphasised,
}: {
  readonly emphasised: boolean;
}) {
  const collapsed = useMailUiSelect((state) => state.listCollapsed);
  const dispatch = useMailUiDispatch();
  return (
    <Button
      aria-label="Thread list"
      aria-pressed={!collapsed}
      className={cn(
        emphasised ? "bg-selected text-ink-secondary" : "text-ink-muted"
      )}
      onClick={() => dispatch({ type: "toggleList" })}
      size="mail-icon"
      variant="ghost"
    >
      <SidebarSimpleIcon className="-scale-x-100" />
    </Button>
  );
}
