import { KbdChord } from "@avazal/ui/components/kbd";
import { PanelFrame } from "@avazal/ui/components/panel-frame/panel-frame";
import { cn } from "@avazal/ui/lib/utils";
import { AnimatePresence, motion } from "motion/react";
import { type ReactNode, type Ref, useRef } from "react";
import { RunClock } from "@/agents/use-now";
import { DemoFrame } from "@/components/landing/demo/demo-frame";
import { demoMotion } from "@/components/landing/demo/demo-motion";
import { DemoPlayback } from "@/components/landing/demo/demo-playback";
import { useDemoLoop } from "@/components/landing/demo/use-demo-loop";
import { WorkspaceDemoAgent } from "@/components/landing/workspace-demo/workspace-demo-agent";
import { WorkspaceDemoChannel } from "@/components/landing/workspace-demo/workspace-demo-channel";
import { WorkspaceDemoCommand } from "@/components/landing/workspace-demo/workspace-demo-command";
import {
  DEMO_NOW,
  demoRuns,
} from "@/components/landing/workspace-demo/workspace-demo-runs";
import {
  demoChannel,
  isComplete,
  type Scene,
  TIMELINE,
} from "@/components/landing/workspace-demo/workspace-demo-script";
import { WorkspaceDemoSidebar } from "@/components/landing/workspace-demo/workspace-demo-sidebar";
import { WorkspaceDemoTabs } from "@/components/landing/workspace-demo/workspace-demo-tabs";
import { type ShortcutId, shortcutOf } from "@/keyboard/shortcuts";

const SHORTCUT: Partial<Record<Scene, ShortcutId>> = {
  focus: "pane.focusNext",
  review: "pane.zoom",
  zoom: "pane.zoom",
};

function DemoPane({
  children,
  className,
  focused,
  name,
  ref,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly focused?: boolean;
  readonly name: string;
  readonly ref?: Ref<HTMLDivElement>;
}) {
  return (
    <motion.div
      animate={{ opacity: 1 }}
      className={cn("flex min-h-0 min-w-0 flex-1", className)}
      data-focused={focused ? "" : undefined}
      data-pane-card={name}
      exit={{ opacity: 0, transition: demoMotion()?.exit }}
      initial={{ opacity: 0 }}
      ref={ref}
      transition={demoMotion()?.enter}
    >
      <PanelFrame className="min-w-0 flex-col" data-card-surface="">
        {children}
      </PanelFrame>
    </motion.div>
  );
}

function DemoStage({
  scene,
  reduced,
}: {
  readonly scene: Scene;
  readonly reduced: boolean;
}) {
  const channel = demoChannel(scene);
  const chat = channel !== null;
  const { domains, tls } = demoRuns(isComplete(scene));
  const focus = scene === "focus" ? "tls" : "domains";
  const splitAgents = !chat && scene !== "zoom";
  const split = splitAgents || scene === "thread";
  const shortcut = SHORTCUT[scene];
  const hint = shortcut === undefined ? null : shortcutOf(shortcut);
  return (
    <RunClock value={DEMO_NOW}>
      <WorkspaceDemoSidebar
        channel={channel}
        domains={domains}
        focus={focus}
        tls={tls}
      />
      <div
        className="relative flex min-w-0 flex-1 flex-col"
        data-workspace-demo={scene}
      >
        <WorkspaceDemoTabs channel={channel} />
        <div
          className="relative flex min-h-0 flex-1 gap-2"
          data-pane-split={split ? "" : undefined}
        >
          <AnimatePresence initial={false} mode="popLayout">
            {chat ? (
              <DemoPane
                className={cn(scene === "thread" && "hidden md:flex")}
                focused={scene !== "thread"}
                key={channel}
                name={channel}
              >
                <WorkspaceDemoChannel channel={channel} />
              </DemoPane>
            ) : (
              <DemoPane
                className={cn(focus === "tls" && "hidden md:flex")}
                focused={focus === "domains"}
                key="domains"
                name="domains"
              >
                <WorkspaceDemoAgent data={domains} />
              </DemoPane>
            )}
            {splitAgents ? (
              <DemoPane
                className={cn(focus === "domains" && "hidden md:flex")}
                focused={focus === "tls"}
                key="tls"
                name="tls"
              >
                <WorkspaceDemoAgent data={tls} />
              </DemoPane>
            ) : null}
            {scene === "thread" ? (
              <DemoPane focused key="thread" name="thread">
                <WorkspaceDemoChannel channel="launch" thread />
              </DemoPane>
            ) : null}
          </AnimatePresence>
        </div>
        <AnimatePresence initial={false}>
          {scene === "command" ? <WorkspaceDemoCommand key="command" /> : null}
          {hint === null || reduced ? null : (
            <motion.div
              animate={{ opacity: 1 }}
              className="pointer-events-none absolute right-2 bottom-24 z-10 flex items-center gap-2 rounded-control bg-menu px-2 py-1 text-ink-muted text-xs shadow-dropdown"
              exit={{ opacity: 0, transition: demoMotion()?.exit }}
              initial={{ opacity: 0 }}
              key={scene}
              transition={demoMotion()?.enter}
            >
              {scene === "review" ? "Restore layout" : hint.label}
              <KbdChord keys={hint.keys.join(" ")} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </RunClock>
  );
}

export function WorkspaceDemo() {
  const frame = useRef<HTMLDivElement>(null);
  const { scene, paused, reduced, toggle } = useDemoLoop(
    frame,
    TIMELINE,
    "review"
  );
  return (
    <figure className="mt-14 sm:mt-16">
      <figcaption className="sr-only">
        Codex and Claude work in parallel on custom domains. Focus and zoom
        panes with keyboard shortcuts, review a pull request, then open the
        launch channel from the command menu and read a Slack thread beside it.
      </figcaption>
      <DemoFrame className="h-120 sm:h-128" ref={frame}>
        <DemoStage reduced={reduced} scene={scene} />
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
