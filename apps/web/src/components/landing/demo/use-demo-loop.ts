import { useReducedMotion } from "@avazal/ui/hooks/use-reduced-motion";
import { useInView } from "motion/react";
import { type RefObject, useEffect, useState } from "react";

type DemoTimeline<Scene> = readonly [
  { readonly duration: number; readonly scene: Scene },
  ...{ readonly duration: number; readonly scene: Scene }[],
];

export function useDemoLoop<Scene extends string>(
  frame: RefObject<HTMLDivElement | null>,
  timeline: DemoTimeline<Scene>,
  staticScene: NoInfer<Scene>
) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduced = useReducedMotion();
  const visible = useInView(frame, { amount: 0.35 });
  const { duration, scene } = timeline[index] ?? timeline[0];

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
          setIndex((step) => (step + 1) % timeline.length);
        }, remaining);
      }
    };

    sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [duration, index, paused, reduced, timeline.length, visible]);

  return {
    scene: reduced ? staticScene : scene,
    paused,
    reduced,
    toggle: () => setPaused((value) => !value),
  };
}
