import { Button } from "@avazal/ui/components/button";
import { useDesktopUpdate } from "@/lib/use-desktop-update";

export function UpdateButton() {
  const { state, install } = useDesktopUpdate();
  if (state.status !== "ready") {
    return null;
  }
  return (
    <Button
      className="mr-1.5"
      data-design="update"
      onClick={install}
      size="mail"
      title={`Restart into Avazal ${state.version}`}
      variant="brand"
    >
      Restart to update
    </Button>
  );
}
