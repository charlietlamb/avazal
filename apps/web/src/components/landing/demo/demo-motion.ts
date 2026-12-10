import { motionTiming } from "@avazal/ui/lib/motion";
import type { Transition } from "motion/react";

type Role = "enter" | "exit" | "reveal";

export interface DemoMotion {
  readonly enter: Transition;
  readonly exit: Transition;
  readonly layout: Transition;
  readonly reveal: Transition;
}

const seconds = (milliseconds: number) => milliseconds / 1000;

const bezier = (easing: string) =>
  (easing.match(/-?\d*\.?\d+/g) ?? []).map(Number) as [
    number,
    number,
    number,
    number,
  ];

const fade = (role: Role): Transition => {
  const { duration, easing } = motionTiming(role);
  return { duration: seconds(duration), ease: bezier(easing) };
};

let cached: DemoMotion | undefined;

export const demoMotion = (): DemoMotion | undefined => {
  if (typeof document === "undefined") {
    return;
  }
  cached ??= {
    enter: fade("enter"),
    exit: fade("exit"),
    reveal: fade("reveal"),
    layout: {
      type: "spring",
      bounce: 0,
      visualDuration: seconds(motionTiming("layout-open").duration),
    },
  };
  return cached;
};
