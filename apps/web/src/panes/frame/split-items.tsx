import { DropdownMenuItem } from "@avazal/ui/components/overlays/dropdown-menu";
import type { SplitSide } from "@/panes/pane-layout";
import { usePaneRoom } from "@/panes/pane-room";
import { usePaneLayout } from "@/panes/pane-store";

export function SplitItems({
  onSplit,
}: {
  readonly onSplit: (side: SplitSide) => void;
}) {
  const room = usePaneRoom(usePaneLayout());
  return (
    <>
      <DropdownMenuItem
        disabled={room !== "open"}
        onClick={() => onSplit("right")}
      >
        Split right
      </DropdownMenuItem>
      <DropdownMenuItem
        disabled={room === "full"}
        onClick={() => onSplit("down")}
      >
        Split down
      </DropdownMenuItem>
    </>
  );
}
