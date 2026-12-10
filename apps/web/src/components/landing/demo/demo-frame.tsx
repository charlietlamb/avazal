import { cn } from "@avazal/ui/lib/utils";
import { MotionConfig } from "motion/react";
import type { ReactNode, Ref } from "react";

export function DemoFrame({
  children,
  className,
  ref,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly ref: Ref<HTMLDivElement>;
}) {
  return (
    <div aria-hidden className={cn("flex", className)} ref={ref}>
      <MotionConfig reducedMotion="user">
        <div
          className="landing-fade landing-frame-fade relative flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl bg-background/80 bg-linear-to-b from-alpha-4 to-transparent p-2 shadow-[inset_0_1px_0_rgb(255_255_255/0.6),0_40px_100px_-30px_rgb(0_0_0/0.3)] ring-1 ring-black/6 backdrop-blur-2xl backdrop-saturate-150 [--landing-step:3] dark:bg-background/75 dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.08),0_40px_100px_-20px_rgb(0_0_0/0.8)] dark:ring-white/10"
          inert
        >
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-ink/25 to-transparent" />
          <div className="landing-fade flex min-h-0 flex-1 [--landing-step:5]">
            {children}
          </div>
        </div>
      </MotionConfig>
    </div>
  );
}
