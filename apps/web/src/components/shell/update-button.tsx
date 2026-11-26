import { Button } from "@avazal/ui/components/buttons/button";
import { DownloadSimpleIcon } from "@phosphor-icons/react";
import { useDesktopUpdate } from "@/lib/desktop/use-desktop-update";

export function UpdateButton() {
  const { state, install } = useDesktopUpdate();
  if (state.status !== "ready" && state.status !== "reinstall") {
    return null;
  }
  const label =
    state.status === "ready"
      ? "Restart to update Avazal"
      : "Download the new Avazal";
  const title =
    state.status === "ready"
      ? `Restart to update to Avazal ${state.version}`
      : `Download Avazal ${state.version} and replace this version in Applications`;
  return (
    <Button
      aria-label={label}
      data-design="update"
      onClick={install}
      size="mail"
      title={title}
      variant="brand"
    >
      <DownloadSimpleIcon className="size-3.5" weight="bold" />
      Update
    </Button>
  );
}
