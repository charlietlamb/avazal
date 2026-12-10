import { useReducedMotion } from "@avazal/ui/hooks/use-reduced-motion";
import { useInView } from "motion/react";
import { type RefObject, useEffect, useState } from "react";
import { TIMELINE } from "@/components/landing/workspace-demo/workspace-demo-script";

export function useWorkspaceDemo(frame: RefObject<HTMLDivElement | null>) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduced = useReducedMotion();
  const visible = useInView(frame, { amount: 0.35 });
  const { duration, scene } = TIMELINE[index] ?? TIMELINE[0];

  useEffect(() => {
    if (reduced || paused || !visible) {
      return;
    }

    let remaining: number = duration;
    let start = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sync = () => {
      if (document.hidden) {
        if (timer !== undefined) {
          clearTimeout(timer);
          timer = undefined;
          remaining = Math.max(0, remaining - (performance.now() - start));
        }
      } else if (timer === undefined) {
        start = performance.now();
        timer = setTimeout(() => {
          setIndex((step) => (step + 1) % TIMELINE.length);
        }, remaining);
      }
    };

    sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [duration, index, paused, reduced, visible]);

  return {
    scene: reduced ? ("split" as const) : scene,
    paused,
    reduced,
    toggle: () => setPaused((value) => !value),
  };
}
