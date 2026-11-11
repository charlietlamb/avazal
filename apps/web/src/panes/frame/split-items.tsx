import { DropdownMenuItem } from "@avazal/ui/components/overlays/dropdown-menu";
import { opensAsPane, type SplitSide } from "@/panes/pane-layout";
import { usePaneRoom } from "@/panes/pane-room";
import { usePaneLayout } from "@/panes/pane-store";

/* Paper MP6: a new column needs width to spare; a stack split only a free slot. */
export function SplitItems({
  href,
  onSplit,
}: {
  readonly href: string;
  readonly onSplit: (side: SplitSide) => void;
}) {
  const room = usePaneRoom(usePaneLayout());
  const blocked = !opensAsPane(href);
  return (
    <>
      <DropdownMenuItem
        disabled={blocked || room !== "open"}
        onClick={() => onSplit("right")}
      >
        Split right
      </DropdownMenuItem>
      <DropdownMenuItem
        disabled={blocked || room === "full"}
        onClick={() => onSplit("down")}
      >
        Split down
      </DropdownMenuItem>
    </>
  );
}
