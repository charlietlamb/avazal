import { KbdChord } from "@avazal/ui/components/kbd";
import { PanelFrame } from "@avazal/ui/components/panel-frame/panel-frame";
import {
  PauseIcon,
  PlayIcon,
  SquareSplitHorizontalIcon,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useRef } from "react";
import { AgentMark } from "@/components/agents/agent-mark";
import { DemoFrame } from "@/components/landing/demo/demo-frame";
import { demoMotion } from "@/components/landing/demo/demo-motion";
import { useWorkspaceDemo } from "@/components/landing/workspace-demo/use-workspace-demo";
import { WorkspaceDemoAgent } from "@/components/landing/workspace-demo/workspace-demo-agent";
import { WorkspaceDemoChannel } from "@/components/landing/workspace-demo/workspace-demo-channel";
import { WorkspaceDemoCommand } from "@/components/landing/workspace-demo/workspace-demo-command";
import { WorkspaceDemoSidebar } from "@/components/landing/workspace-demo/workspace-demo-sidebar";
import { WorkspaceDemoTabs } from "@/components/landing/workspace-demo/workspace-demo-tabs";

export function WorkspaceDemo() {
  const frame = useRef<HTMLDivElement>(null);
  const { scene, paused, reduced, toggle } = useWorkspaceDemo(frame);
  const split = scene === "split" || scene === "command" || scene === "return";
  const channel = scene === "channel";
  const showChannel = split || channel;
  const timing = demoMotion();
  return (
    <figure className="mt-14 sm:mt-16">
      <figcaption className="sr-only">
        A Workspace demo: Codex checks GitHub and Linear, drafts a Slack update,
        and opens the launch channel alongside the agent conversation. Tabs and
        keyboard shortcuts keep both views close.
      </figcaption>
      <DemoFrame className="h-120 sm:h-128" ref={frame}>
        <WorkspaceDemoSidebar channel={channel} />
        <div
          className="relative flex min-w-0 flex-1 flex-col"
          data-workspace-demo={scene}
        >
          <WorkspaceDemoTabs channel={channel} showChannel={showChannel} />
          <div className="flex min-h-0 flex-1 gap-1.5">
            <PanelFrame className="min-w-0 flex-col border-border">
              <AnimatePresence initial={false} mode="popLayout">
                <motion.div
                  animate={{ opacity: 1 }}
                  className="relative flex min-h-0 w-full flex-1 flex-col"
                  exit={{ opacity: 0, transition: timing?.exit }}
                  initial={{ opacity: 0 }}
                  key={channel ? "channel" : "agent"}
                  transition={timing?.enter}
                >
                  {channel ? (
                    <WorkspaceDemoChannel />
                  ) : (
                    <>
                      <header className="flex h-11 shrink-0 items-center gap-2 border-border-subtle border-b px-3 text-ink text-label">
                        <AgentMark harness="codex" />
                        <span className="truncate font-semibold">
                          Custom domains
                        </span>
                        <div className="ml-auto flex shrink-0 items-center gap-1.5 text-ink-muted">
                          <AnimatePresence initial={false}>
                            {scene === "split" && !reduced ? (
                              <motion.span
                                animate={{ opacity: 1 }}
                                className="hidden text-xs lg:inline"
                                exit={{ opacity: 0, transition: timing?.exit }}
                                initial={{ opacity: 0 }}
                                transition={timing?.enter}
                              >
                                Split right
                              </motion.span>
                            ) : null}
                          </AnimatePresence>
                          <SquareSplitHorizontalIcon className="size-4 text-icon" />
                        </div>
                      </header>
                      <WorkspaceDemoAgent scene={scene} />
                    </>
                  )}
                </motion.div>
              </AnimatePresence>
            </PanelFrame>
            <AnimatePresence initial={false}>
              {split ? (
                <motion.div
                  animate={{ opacity: 1, x: 0 }}
                  className="hidden w-[37%] min-w-0 shrink-0 lg:flex"
                  exit={{ opacity: 0, x: 8, transition: timing?.exit }}
                  initial={{ opacity: 0, x: 8 }}
                  transition={timing?.enter}
                >
                  <PanelFrame className="min-w-0 border-border">
                    <WorkspaceDemoChannel />
                  </PanelFrame>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
          <AnimatePresence initial={false}>
            {scene === "command" ? <WorkspaceDemoCommand /> : null}
            {scene === "channel" ? (
              <motion.div
                animate={{ opacity: 1, y: 0 }}
                className="absolute top-3 right-2 z-10 flex items-center gap-1.5 rounded-control border border-border bg-popover px-2 py-1 text-ink-muted text-xs max-sm:top-20"
                exit={{ opacity: 0, transition: timing?.exit }}
                initial={{ opacity: 0, y: -3 }}
                transition={timing?.enter}
              >
                New tab <KbdChord keys="mod+t" />
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      </DemoFrame>
      <div className="relative -mt-2 flex h-7 justify-end">
        {reduced ? null : (
          <button
            aria-label={
              paused ? "Resume Workspace demo" : "Pause Workspace demo"
            }
            className="flex size-7 items-center justify-center rounded-control text-ink-muted hover:bg-alpha-4 focus-visible:outline-1 focus-visible:outline-foreground"
            onClick={toggle}
            type="button"
          >
            {paused ? (
              <PlayIcon className="size-3.5" />
            ) : (
              <PauseIcon className="size-3.5" />
            )}
          </button>
        )}
      </div>
    </figure>
  );
}
