import type { PaneLayout } from "@/panes/pane-layout";
import { useNarrowPanes } from "@/panes/pane-room";
import {
  useFocusedPane,
  usePaneLayout,
  useZoomedPane,
} from "@/panes/pane-store";

export interface SoloPane {
  readonly layout: PaneLayout;
  readonly shown: string;
  readonly zoomed: boolean;
}

export function useSoloPane(): SoloPane | null {
  const layout = usePaneLayout();
  const focused = useFocusedPane();
  const zoomed = useZoomedPane();
  const narrow = useNarrowPanes(layout);
  const shown = narrow ? focused : zoomed;
  if (layout.columns.length === 0 || shown === null) {
    return null;
  }
  return { layout, shown, zoomed: !narrow };
}
