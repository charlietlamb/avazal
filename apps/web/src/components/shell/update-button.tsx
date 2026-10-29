import { Button } from "@avazal/ui/components/button";
import { ArrowClockwiseIcon, DownloadSimpleIcon } from "@phosphor-icons/react";
import { useDesktopUpdate } from "@/lib/use-desktop-update";

export function UpdateButton() {
  const { state, install } = useDesktopUpdate();
  const ready = state.status === "ready";
  const label = ready ? "Restart to update Avazal" : "Reload Avazal";
  const Icon = ready ? DownloadSimpleIcon : ArrowClockwiseIcon;
  return (
    <Button
      aria-label={label}
      className={ready ? "text-success hover:text-success" : undefined}
      data-design="update"
      onClick={ready ? install : () => window.location.reload()}
      size="icon-sm"
      title={label}
      variant="titlebar"
    >
      <Icon className="size-4" />
    </Button>
  );
}
