export const ENTER_MOTION =
  "starting:opacity-0 transition-[opacity,translate,scale] duration-enter ease-out motion-reduce:transition-opacity";

const token = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();

const milliseconds = (value: string) =>
  Number.parseFloat(value) * (value.endsWith("ms") ? 1 : 1000);

export const motionTiming = (
  role: "enter" | "exit" | "reveal" | "layout-open" | "layout-close",
  curve: "out" | "layout" = "out"
) => ({
  duration: milliseconds(token(`--transition-duration-${role}`)),
  easing: token(`--ease-${curve}`),
});
