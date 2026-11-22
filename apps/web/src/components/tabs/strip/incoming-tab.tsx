import { ENTER_MOTION } from "@avazal/ui/lib/motion";
import { cn } from "@avazal/ui/lib/utils";
import { TabSlot } from "@/components/tabs/strip/tab-slot";
import { TabFace } from "@/components/tabs/tab-face";
import { PaneGlyph } from "@/components/tabs/tab-icons";
import { TAB } from "@/components/tabs/tab-styles";

export function IncomingTab({ label }: { readonly label: string }) {
  return (
    <li
      aria-hidden
      className={cn(
        TAB,
        "origin-left starting:scale-96 bg-primary/10 text-ink ring-1 ring-primary ring-inset hover:bg-primary/10",
        ENTER_MOTION
      )}
      data-pane-drop-zone="tab"
    >
      <TabFace active mark={<PaneGlyph />} title={label} />
      <TabSlot active indicator={null} />
    </li>
  );
}
