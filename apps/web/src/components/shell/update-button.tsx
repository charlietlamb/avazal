import { Button } from "@avazal/ui/components/button";
import { ArrowCircleUpIcon, ArrowClockwiseIcon } from "@phosphor-icons/react";
import { useDesktopUpdate } from "@/lib/use-desktop-update";

export function UpdateButton() {
  const { state, install } = useDesktopUpdate();
  if (state.status === "ready") {
    return (
      <Button
        className="gap-1.5 px-2 text-brand-text text-sm hover:text-brand-text"
        data-design="update"
        onClick={install}
        size="sm"
        title={`Restart to update to Avazal ${state.version}`}
        variant="titlebar"
      >
        <ArrowCircleUpIcon className="size-3.5" weight="bold" />
        Update
      </Button>
    );
  }
  return (
    <Button
      aria-label="Reload Avazal"
      data-design="update"
      onClick={() => window.location.reload()}
      size="icon-sm"
      title="Reload Avazal"
      variant="titlebar"
    >
      <ArrowClockwiseIcon className="size-4" />
    </Button>
  );
}
