import { cn } from "@avazal/ui/lib/utils";
import { motion } from "motion/react";
import type { Ref } from "react";
import { demoMotion } from "@/components/landing/inbox-demo/inbox-demo-motion";
import { InboxDemoSource } from "@/components/landing/inbox-demo/inbox-demo-source";
import { InboxDemoSwap } from "@/components/landing/inbox-demo/inbox-demo-swap";
import type { DemoRow } from "@/components/landing/inbox-demo/use-inbox-demo";
import { doneGlyph } from "@/ledger/components/icon/glyphs/inbox-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";

export function InboxDemoRow({
  row,
  selected,
  ref,
}: {
  readonly row: DemoRow;
  readonly selected: boolean;
  readonly ref?: Ref<HTMLDivElement>;
}) {
  const { ask } = row;
  const answer = row.stage === "resolved" ? ask.resolution : undefined;
  const timing = demoMotion();
  return (
    <motion.div
      animate={{ opacity: 1, scale: 1, transition: timing?.reveal }}
      className="relative flex min-w-0 flex-col gap-1.5 px-3 py-2.5"
      exit={{ opacity: 0, scale: 0.98, transition: timing?.exit }}
      initial={{ opacity: 0, scale: 0.98 }}
      layout="position"
      ref={ref}
      transition={{ layout: timing?.layout }}
    >
      {selected ? (
        <motion.div
          className="absolute inset-0 rounded-md bg-selected"
          layoutId="inbox-demo-selected"
          transition={timing?.layout}
        />
      ) : null}
      <div className="relative flex items-center gap-2">
        <span
          className={cn(
            "min-w-0 flex-1 truncate text-sm transition-colors",
            answer && "text-ink-faint",
            !answer && (row.unread || selected)
              ? "font-medium text-ink"
              : "text-ink-secondary"
          )}
        >
          {ask.title}
        </span>
        <span
          className={cn(
            "text-xs tabular-nums transition-colors",
            selected ? "text-ink-muted" : "text-ink-faint"
          )}
        >
          {ask.age}
        </span>
      </div>
      <InboxDemoSwap
        className="relative flex min-w-0 items-center gap-1.5 text-[13px]/4.5"
        swapKey={answer ? "answered" : "asked"}
      >
        {answer ? (
          <>
            <Icon className="text-ink-muted" glyph={doneGlyph} size={16} />
            <span className="truncate text-ink-muted">{answer.summary}</span>
          </>
        ) : (
          <>
            <PersonAvatar person={ask.who} size={16} />
            <span className="truncate text-ink-body">{ask.cause}</span>
          </>
        )}
        <InboxDemoSource
          className="ml-1 shrink-0 text-ink-faint"
          kind={ask.source}
          size={12}
        />
        <span className="truncate text-ink-faint text-xs">{ask.place}</span>
      </InboxDemoSwap>
    </motion.div>
  );
}
