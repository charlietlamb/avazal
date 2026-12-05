import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
  useResizableLayout,
} from "@avazal/ui/components/ui/resizable";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import type { LayoutStorage } from "react-resizable-panels";

const UNSAVED: LayoutStorage = { getItem: () => null, setItem: () => null };

export function SidePaneLayout({
  children,
  defaultSize,
  id,
  pane,
  raised = false,
}: {
  readonly children: ReactNode;
  readonly defaultSize?: number;
  readonly id?: string;
  readonly pane: ReactNode;
  readonly raised?: boolean;
}) {
  const { defaultLayout, onLayoutChanged } = useResizableLayout({
    id: id ?? "side-pane",
    panelIds: pane ? ["side-pane-content", "side-pane"] : ["side-pane-content"],
    onlySaveAfterUserInteractions: true,
    storage: id ? localStorage : UNSAVED,
  });
  return (
    <ResizablePanelGroup
      className={cn(
        "min-h-0 min-w-0 flex-1",
        pane &&
          "max-lg:[&>[data-panel]:first-child]:hidden! max-lg:[&>[data-panel]:last-child]:flex-1!"
      )}
      defaultLayout={defaultLayout}
      onLayoutChanged={onLayoutChanged}
      orientation="horizontal"
    >
      <ResizablePanel
        className="flex min-h-0 min-w-0"
        id="side-pane-content"
        minSize={320}
      >
        {children}
      </ResizablePanel>
      {pane && (
        <>
          <ResizableHandle
            aria-label="Resize side pane"
            className={cn(
              "shrink-0 transition-colors hover:bg-line-strong focus-visible:bg-line-strong data-[separator=active]:bg-line-strong max-lg:hidden",
              raised && "w-2 bg-transparent"
            )}
          />
          <ResizablePanel
            className="min-h-0 min-w-0"
            defaultSize={defaultSize ?? (raised ? 400 : 380)}
            groupResizeBehavior="preserve-pixel-size"
            id="side-pane"
            maxSize={640}
            minSize={300}
          >
            {pane}
          </ResizablePanel>
        </>
      )}
    </ResizablePanelGroup>
  );
}
