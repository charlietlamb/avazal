import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@avazal/ui/components/ui/resizable";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function SidePaneLayout({
  children,
  pane,
  raised = false,
}: {
  readonly children: ReactNode;
  readonly pane: ReactNode;
  readonly raised?: boolean;
}) {
  return (
    <ResizablePanelGroup
      className={cn(
        "min-h-0 min-w-0 flex-1",
        pane &&
          "max-lg:[&>[data-panel]:first-child]:hidden! max-lg:[&>[data-panel]:last-child]:flex-1!"
      )}
      orientation="horizontal"
    >
      <ResizablePanel className="flex min-h-0 min-w-0" minSize={320}>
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
            defaultSize={raised ? 400 : 380}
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
