import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";
import { demoMotion } from "@/components/landing/inbox-demo/inbox-demo-motion";

export function InboxDemoSwap({
  swapKey,
  className,
  children,
}: {
  readonly swapKey: string;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  const timing = demoMotion();
  return (
    <AnimatePresence initial={false} mode="wait">
      <motion.div
        animate={{ opacity: 1, transition: timing?.reveal }}
        className={className}
        exit={{ opacity: 0, transition: timing?.exit }}
        initial={{ opacity: 0 }}
        key={swapKey}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
