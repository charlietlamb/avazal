import { Button } from "@avazal/ui/components/button";
import { cn } from "@avazal/ui/lib/utils";
import { SidebarSimpleIcon } from "@phosphor-icons/react";
import { useMailUi } from "@/mail/use-mail-ui";

export function ListToggleButton({
  emphasised,
}: {
  readonly emphasised: boolean;
}) {
  const { state, dispatch } = useMailUi();
  return (
    <Button
      aria-label={state.listCollapsed ? "Show list" : "Hide list"}
      aria-pressed={!state.listCollapsed}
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
