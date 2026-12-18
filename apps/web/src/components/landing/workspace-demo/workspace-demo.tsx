import { useRef } from "react";
import { DemoFrame } from "@/components/landing/demo/demo-frame";
import { DemoPlayback } from "@/components/landing/demo/demo-playback";
import { useDemoLoop } from "@/components/landing/demo/use-demo-loop";
import { WorkspaceDemoDrag } from "@/components/landing/workspace-demo/workspace-demo-drag";
import { WorkspaceDemoPane } from "@/components/landing/workspace-demo/workspace-demo-pane";
import { WorkspaceDemoRail } from "@/components/landing/workspace-demo/workspace-demo-rail";
import {
  LAYOUTS,
  TIMELINE,
} from "@/components/landing/workspace-demo/workspace-demo-script";
import { WorkspaceDemoSidebar } from "@/components/landing/workspace-demo/workspace-demo-sidebar";
import { WorkspaceDemoTabs } from "@/components/landing/workspace-demo/workspace-demo-tabs";

export function WorkspaceDemo() {
  const frame = useRef<HTMLDivElement>(null);
  const { scene, paused, reduced, toggle } = useDemoLoop(
    frame,
    TIMELINE,
    "complete"
  );
  const { primary, secondary, sidebar, showPrimaryOnMobile } = LAYOUTS[scene];
  const overview = primary === "todos" || primary === "inbox";
  const running = !(paused || reduced);
  const drag = scene === "drag";

  return (
    <figure className="mt-9 sm:mt-12">
      <figcaption className="sr-only">
        Open design and engineering side by side, reply in a thread, find a
        canvas in a new tab, and check your to-dos and inbox.
      </figcaption>
      <DemoFrame
        className="@container relative h-104 md:aspect-[16/10] md:h-auto"
        ref={frame}
      >
        <WorkspaceDemoRail active={overview ? primary : "chat"} />
        {sidebar ? <WorkspaceDemoSidebar dragging={drag} /> : null}
        <div
          className="flex min-w-0 flex-1 flex-col"
          data-workspace-demo={scene}
        >
          <WorkspaceDemoTabs scene={scene} sidebar={sidebar === true} />
          <div className="flex min-h-0 flex-1 gap-2">
            <WorkspaceDemoPane
              className={
                secondary && !showPrimaryOnMobile ? "hidden md:flex" : undefined
              }
              pane={primary}
              running={running}
              scene={scene}
            />
            {secondary ? (
              <WorkspaceDemoPane
                className={showPrimaryOnMobile ? "hidden md:flex" : undefined}
                pane={secondary}
                running={running}
                scene={scene}
              />
            ) : null}
          </div>
        </div>
        {drag ? <WorkspaceDemoDrag paused={paused} /> : null}
      </DemoFrame>
      <DemoPlayback
        name="Workspace"
        paused={paused}
        reduced={reduced}
        toggle={toggle}
      />
    </figure>
  );
}
