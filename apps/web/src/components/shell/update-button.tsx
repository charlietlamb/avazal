import { Button } from "@avazal/ui/components/buttons/button";
import { DownloadSimpleIcon } from "@phosphor-icons/react";
import { useDesktopUpdate } from "@/lib/desktop/use-desktop-update";

export function UpdateButton() {
  const { state, install } = useDesktopUpdate();
  if (state.status !== "ready") {
    return null;
  }
  return (
    <Button
      aria-label="Restart to update Avazal"
      data-design="update"
      onClick={install}
      size="mail"
      title={`Restart to update to Avazal ${state.version}`}
      variant="brand"
    >
      <DownloadSimpleIcon className="size-3.5" weight="bold" />
      Update
    </Button>
  );
}
