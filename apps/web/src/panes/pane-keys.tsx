import { useKeymap } from "@avazal/ui/hooks/keyboard/use-keymap";
import {
  focusedPane,
  paneLayout,
  stepPaneFocus,
  toggleZoom,
} from "@/panes/pane-store";

const zoom = () => {
  if (paneLayout().columns.length === 0) {
    return false;
  }
  toggleZoom(focusedPane());
  return true;
};

/* Window-wide pane keys: ⌥⌘← / ⌥⌘→ move focus, ⌘⇧↵ zooms the focused pane. */
export function PaneKeys(): null {
  useKeymap(
    {
      "mod+alt+arrowright": () => stepPaneFocus(1),
      "mod+alt+arrowleft": () => stepPaneFocus(-1),
      "mod+shift+enter": zoom,
    },
    { anyPane: true, capture: true, stop: true }
  );
  return null;
}
