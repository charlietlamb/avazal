import { Button } from "@avazal/ui/components/button";
import { DownloadGlyph } from "@/components/tabs/tab-icons";
import { useDesktopUpdate } from "@/lib/use-desktop-update";

export function UpdateButton() {
  const { state, install } = useDesktopUpdate();
  if (state.status !== "ready") {
    return null;
  }
  return (
    <Button
      className="h-7 gap-1.5 rounded-control px-2 text-ink text-label leading-5 tracking-normal hover:text-ink"
      data-design="update"
      onClick={install}
      size={null}
      title={`Restart into Avazal ${state.version}`}
      variant="ghost"
    >
      <DownloadGlyph />
      Restart to update
    </Button>
  );
}
