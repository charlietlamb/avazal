import { AnimatePresence } from "motion/react";
import { useRef } from "react";
import { DemoFrame } from "@/components/landing/demo/demo-frame";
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
    <DemoFrame className={className} ref={frame}>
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
          {open ? <InboxDemoDetail pressed={state.pressed} row={open} /> : null}
        </div>
      </div>
    </DemoFrame>
  );
}
