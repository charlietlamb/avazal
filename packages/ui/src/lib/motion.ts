export const ENTER_MOTION =
  "starting:opacity-0 transition-[opacity,translate,scale] duration-enter ease-out motion-reduce:starting:translate-none motion-reduce:starting:scale-100";

const token = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export const motionTiming = (
  role: "enter" | "exit" | "reveal"
): KeyframeAnimationOptions => ({
  duration: Number.parseFloat(token(`--transition-duration-${role}`)),
  easing: token("--ease-out"),
});
