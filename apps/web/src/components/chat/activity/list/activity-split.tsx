import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
  useResizableLayout,
} from "@avazal/ui/components/ui/resizable";
import type { ReactNode } from "react";

const LIST = "activity-list";
const PREVIEW = "activity-preview";

/* The list keeps its pixel width as the window changes; dragging the divider
   sets it and the width is remembered. */
export function ActivitySplit({
  list,
  preview,
}: {
  readonly list: ReactNode;
  readonly preview: ReactNode;
}) {
  const { defaultLayout, onLayoutChanged } = useResizableLayout({
    id: "avazal:activity-split",
    panelIds: [LIST, PREVIEW],
    onlySaveAfterUserInteractions: true,
  });
  return (
    <ResizablePanelGroup
      className="min-h-0 min-w-0 flex-1"
      defaultLayout={defaultLayout}
      onLayoutChanged={onLayoutChanged}
      orientation="horizontal"
    >
      <ResizablePanel
        className="flex min-h-0 min-w-0"
        defaultSize={340}
        groupResizeBehavior="preserve-pixel-size"
        id={LIST}
        maxSize={560}
        minSize={240}
      >
        {list}
      </ResizablePanel>
      <ResizableHandle
        aria-label="Resize list"
        className="shrink-0 bg-border transition-colors hover:bg-line-strong focus-visible:bg-line-strong data-[separator=active]:bg-primary/60"
      />
      <ResizablePanel
        className="flex min-h-0 min-w-0"
        id={PREVIEW}
        minSize={360}
      >
        {preview}
      </ResizablePanel>
    </ResizablePanelGroup>
  );
}
