import { cn } from "@avazal/ui/lib/utils";
import { AnimatePresence, motion } from "motion/react";
import { InboxDemoEvent } from "@/components/landing/inbox-demo/inbox-demo-event";
import { demoMotion } from "@/components/landing/inbox-demo/inbox-demo-motion";
import { InboxDemoSource } from "@/components/landing/inbox-demo/inbox-demo-source";
import { InboxDemoSwap } from "@/components/landing/inbox-demo/inbox-demo-swap";
import type { DemoRow } from "@/components/landing/inbox-demo/use-inbox-demo";
import { chevronRightGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import {
  doneGlyph,
  targetGlyph,
} from "@/ledger/components/icon/glyphs/inbox-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import { InboxDoneButton } from "@/ledger/features/inbox/inbox-done-button";
import { InboxOpen } from "@/ledger/features/inbox/inbox-open";

const ignore = () => undefined;

export function InboxDemoDetail({
  row,
  pressed,
}: {
  readonly row: DemoRow;
  readonly pressed: boolean;
}) {
  const { ask, stage, key } = row;
  const { resolution } = ask;
  const timing = demoMotion();
  const resolved = stage === "resolved" && resolution !== undefined;
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="flex h-13 shrink-0 items-center gap-2 border-border-subtle border-b pr-3 pl-6">
        <InboxDemoSwap
          className="flex min-w-0 flex-1 items-center gap-2"
          swapKey={key}
        >
          <InboxDemoSource kind={ask.source} size={14} />
          <span className="shrink-0 text-ink-muted text-label/4.5">
            {ask.place}
          </span>
          <Icon
            className="text-ink-ghost"
            glyph={chevronRightGlyph}
            size={12}
          />
          <span className="min-w-0 flex-1 truncate font-medium text-ink text-label/4.5">
            {ask.title}
          </span>
        </InboxDemoSwap>
        <InboxDoneButton
          className={cn(pressed && "bg-alpha-8 text-ink [&_kbd]:text-ink")}
          onDone={ignore}
        />
      </div>
      <InboxDemoSwap
        className="flex h-12 shrink-0 items-center gap-2 border-border-subtle border-b pr-3 pl-6"
        swapKey={`${key}-${stage}`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Icon
            className={resolved ? "text-ink" : "text-icon"}
            glyph={resolved ? doneGlyph : targetGlyph}
            size={14}
          />
          <p
            className={cn(
              "min-w-0 flex-1 truncate text-label/4.5",
              resolved ? "text-ink-muted" : "text-ink-faint"
            )}
          >
            {resolved ? resolution.line : ask.exit}
          </p>
        </div>
        {ask.source === "slack" || ask.source === "github" ? (
          <InboxOpen href="#" kind={ask.source} />
        ) : null}
      </InboxDemoSwap>
      <InboxDemoSwap
        className="flex min-h-0 flex-1 flex-col gap-7 overflow-hidden px-6 pt-8 sm:px-12"
        swapKey={key}
      >
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 text-[13px]/5 text-ink-faint">
            <PersonAvatar person={ask.who} size={18} />
            <span>
              <span className="font-medium text-ink">{ask.who.name}</span> ·{" "}
              {ask.cause} · {ask.age}
            </span>
          </div>
          <h3 className="text-balance font-semibold text-ink text-xl/7 tracking-tight">
            {ask.title}
          </h3>
        </div>
        <div className="flex flex-col gap-5 border-border-subtle border-t pt-6">
          {ask.history.map((event) => (
            <InboxDemoEvent
              action={event.action}
              key={event.text}
              time={event.time}
              who={event.who}
            >
              <p className="text-ink-body text-sm">{event.text}</p>
            </InboxDemoEvent>
          ))}
          <InboxDemoEvent
            action={`asked you in ${ask.place}`}
            time={ask.age}
            who={ask.who}
          >
            <p className="text-[15px]/6 text-ink">
              <span className="text-attention">@Charlie</span> {ask.question}
            </p>
          </InboxDemoEvent>
          <AnimatePresence initial={false}>
            {resolution && stage !== "waiting" ? (
              <motion.div
                animate={{ height: "auto", opacity: 1 }}
                className="-mt-5 overflow-hidden"
                initial={{ height: 0, opacity: 0 }}
                transition={{ height: timing?.layout, opacity: timing?.reveal }}
              >
                <InboxDemoEvent
                  action={resolution.event.action}
                  className="pt-5"
                  time={resolution.event.time}
                  who={resolution.event.who}
                >
                  <p className="text-ink-body text-sm">
                    {resolution.event.text}
                  </p>
                </InboxDemoEvent>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      </InboxDemoSwap>
    </div>
  );
}
