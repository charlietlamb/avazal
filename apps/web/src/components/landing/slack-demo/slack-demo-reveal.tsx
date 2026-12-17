import { motion } from "motion/react";
import type { ReactNode } from "react";
import { demoMotion } from "@/components/landing/demo/demo-motion";

export function SlackDemoReveal({
  children,
  shown,
  reduced,
  className,
}: {
  readonly children: ReactNode;
  readonly shown: boolean;
  readonly reduced: boolean;
  readonly className?: string;
}) {
  const timing = demoMotion();
  return (
    <motion.div
      animate={{ opacity: Number(shown), y: shown || reduced ? 0 : 3 }}
      className={className}
      initial={false}
      transition={shown ? timing?.enter : timing?.exit}
    >
      {children}
    </motion.div>
  );
}
