import { cn } from "@avazal/ui/lib/utils";
import { AnimatePresence, MotionConfig } from "motion/react";
import { useRef } from "react";
import { InboxDemoDetail } from "@/components/landing/inbox-demo/inbox-demo-detail";
import { InboxDemoRow } from "@/components/landing/inbox-demo/inbox-demo-row";
import { InboxDemoSidebar } from "@/components/landing/inbox-demo/inbox-demo-sidebar";
import { useInboxDemo } from "@/components/landing/inbox-demo/use-inbox-demo";

export function InboxDemo({ className }: { readonly className?: string }) {
  const frame = useRef<HTMLDivElement>(null);
  const state = useInboxDemo(frame);
  const open = state.rows.find((row) => row.key === state.selected);
  const waiting = state.rows.filter((row) => row.stage !== "resolved").length;
  return (
    <div aria-hidden className={cn("flex", className)} ref={frame}>
      <MotionConfig reducedMotion="user">
        <div
          className="landing-fade landing-frame-fade relative flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl bg-background/80 bg-linear-to-b from-alpha-4 to-transparent p-2 shadow-[inset_0_1px_0_rgb(255_255_255/0.6),0_40px_100px_-30px_rgb(0_0_0/0.3)] ring-1 ring-black/6 backdrop-blur-2xl backdrop-saturate-150 [--landing-step:3] dark:bg-background/75 dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.08),0_40px_100px_-20px_rgb(0_0_0/0.8)] dark:ring-white/10"
          inert
        >
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-ink/25 to-transparent" />
          <div className="landing-fade flex min-h-0 flex-1 [--landing-step:5]">
            <InboxDemoSidebar waiting={waiting} />
            <div className="flex min-w-0 flex-1 overflow-clip rounded-[10px] bg-panel ring-1 ring-border">
              <div className="flex w-full min-w-0 flex-col border-border-subtle px-2 md:w-85 md:shrink-0 md:border-r">
                <div className="flex h-13 shrink-0 items-center justify-between px-3">
                  <span className="font-medium text-ink text-sm">Inbox</span>
                  <span className="text-ink-subtle text-xs tabular-nums">
                    {waiting}
                  </span>
                </div>
                <div className="relative flex flex-col">
                  <AnimatePresence initial={false} mode="popLayout">
                    {state.rows.map((row) => (
                      <InboxDemoRow
                        key={row.key}
                        row={row}
                        selected={row.key === state.selected}
                      />
                    ))}
                  </AnimatePresence>
                </div>
              </div>
              <div className="hidden min-w-0 flex-1 md:flex">
                {open ? (
                  <InboxDemoDetail pressed={state.pressed} row={open} />
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </MotionConfig>
    </div>
  );
}
