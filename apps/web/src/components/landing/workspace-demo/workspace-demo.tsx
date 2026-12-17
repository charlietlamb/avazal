import { PanelFrame } from "@avazal/ui/components/panel-frame/panel-frame";
import { cn } from "@avazal/ui/lib/utils";
import { useRef } from "react";
import { RunClock } from "@/agents/use-now";
import { DemoFrame } from "@/components/landing/demo/demo-frame";
import { DemoPlayback } from "@/components/landing/demo/demo-playback";
import { useDemoLoop } from "@/components/landing/demo/use-demo-loop";
import { WorkspaceDemoAgent } from "@/components/landing/workspace-demo/workspace-demo-agent";
import { WorkspaceDemoChannel } from "@/components/landing/workspace-demo/workspace-demo-channel";
import {
  DEMO_NOW,
  demoRun,
} from "@/components/landing/workspace-demo/workspace-demo-runs";
import { TIMELINE } from "@/components/landing/workspace-demo/workspace-demo-script";
import { WorkspaceDemoSidebar } from "@/components/landing/workspace-demo/workspace-demo-sidebar";
import { WorkspaceDemoTabs } from "@/components/landing/workspace-demo/workspace-demo-tabs";

const PANE = "min-w-0 flex-col [--pane-edge:var(--color-border)]";

export function WorkspaceDemo() {
  const frame = useRef<HTMLDivElement>(null);
  const { scene, paused, reduced, toggle } = useDemoLoop(
    frame,
    TIMELINE,
    "review"
  );
  const chat =
    scene === "channel" || scene === "thread" || scene === "resolved";
  const thread = scene === "thread";
  const run = demoRun(scene !== "working");

  return (
    <figure className="mt-9 sm:mt-12">
      <figcaption className="sr-only">
        Codex fixes a redirect and opens a pull request. Switch to the launch
        channel, read a teammate’s reply in a thread, then return to the
        channel.
      </figcaption>
      <DemoFrame className="h-108 sm:h-120 lg:h-128" ref={frame}>
        <RunClock value={DEMO_NOW}>
          <WorkspaceDemoSidebar chat={chat} data={run} />
          <div
            className="flex min-w-0 flex-1 flex-col"
            data-workspace-demo={scene}
          >
            <WorkspaceDemoTabs active={chat ? "channel" : "agent"} />
            <div className="flex min-h-0 flex-1 gap-2">
              <PanelFrame
                className={cn(PANE, thread && "hidden lg:flex")}
                data-demo-pane={chat ? "channel" : "agent"}
              >
                {chat ? (
                  <WorkspaceDemoChannel resolved={scene === "resolved"} />
                ) : (
                  <WorkspaceDemoAgent data={run} />
                )}
              </PanelFrame>
              {thread ? (
                <PanelFrame
                  className={cn(PANE, "lg:w-80 lg:flex-none xl:w-88")}
                  data-demo-pane="thread"
                >
                  <WorkspaceDemoChannel thread />
                </PanelFrame>
              ) : null}
            </div>
          </div>
        </RunClock>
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
