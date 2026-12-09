export type FrameState = "blank" | "empty" | "loading" | "content";

export interface DashboardTrace {
  readonly events: { start: number; duration: number }[];
  readonly frames: { t: number; state: FrameState; gap: number }[];
  readonly longTasks: { start: number; duration: number }[];
  readonly shifts: { t: number; value: number }[];
}

declare global {
  interface Window {
    __dash: DashboardTrace;
  }
}

export const observeDashboard = () => {
  performance.setResourceTimingBufferSize(2000);
  const trace: DashboardTrace = {
    events: [],
    frames: [],
    longTasks: [],
    shifts: [],
  };
  window.__dash = trace;
  const shown = (selector: string) =>
    [...document.querySelectorAll(selector)].some(
      (element) => element.getClientRects().length > 0
    );
  const LOADING = '[data-skeleton], [aria-busy="true"], [role=status]';
  const stateNow = (): FrameState => {
    if (!shown("[data-slot=sidebar-wrapper]")) {
      return "blank";
    }
    if (!shown("[data-slot=sidebar-wrapper] h1")) {
      return shown(LOADING) ? "loading" : "empty";
    }
    if (
      location.pathname === "/" &&
      !shown("[data-index]") &&
      !(document.body?.innerText ?? "").includes("No events")
    ) {
      return shown(LOADING) ? "loading" : "empty";
    }
    return "content";
  };
  let last = performance.now();
  const sample = () => {
    const now = performance.now();
    trace.frames.push({ t: now, state: stateNow(), gap: now - last });
    last = now;
    requestAnimationFrame(sample);
  };
  requestAnimationFrame(sample);
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      trace.longTasks.push({
        start: entry.startTime,
        duration: entry.duration,
      });
    }
  }).observe({ type: "longtask", buffered: true });
  const eventOptions = {
    type: "event",
    buffered: true,
    durationThreshold: 16,
  };
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      trace.events.push({ start: entry.startTime, duration: entry.duration });
    }
  }).observe(eventOptions);
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      if (
        "hadRecentInput" in entry &&
        entry.hadRecentInput === false &&
        "value" in entry &&
        typeof entry.value === "number"
      ) {
        trace.shifts.push({ t: entry.startTime, value: entry.value });
      }
    }
  }).observe({ type: "layout-shift", buffered: true });
};
