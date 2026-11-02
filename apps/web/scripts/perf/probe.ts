export const BUSY = '[data-skeleton], [aria-busy="true"], .animate-pulse';

export interface Target {
  readonly selector: string;
  readonly text?: string;
}

interface Shift {
  readonly src: string[];
  readonly t: number;
  readonly v: number;
}

interface InteractionRun {
  busyFrames: number;
  frames: number;
  inputAt: number | null;
  paintAt: number | null;
}

declare global {
  interface Window {
    __cls: number;
    __lcp: number;
    __perfArm: (target: Target, busy: string) => void;
    __perfRun: InteractionRun | null;
    __perfStop: () => void;
    __shifts: Shift[];
  }
}

export const observe = () => {
  window.__cls = 0;
  window.__lcp = 0;
  window.__shifts = [];
  window.__perfRun = null;
  window.__perfStop = () => undefined;
  const describe = (node?: Node | null) => {
    if (!(node instanceof Element)) {
      return node?.nodeName ?? "?";
    }
    const cls = node.getAttribute("class")?.split(" ").slice(0, 3).join(".");
    return `${node.tagName.toLowerCase()}${node.id ? `#${node.id}` : ""}${cls ? `.${cls}` : ""}`;
  };
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries() as unknown as {
      startTime: number;
      value: number;
      sources: { node?: Node }[];
    }[]) {
      window.__cls += entry.value;
      window.__shifts.push({
        t: Math.round(entry.startTime),
        v: Number(entry.value.toFixed(4)),
        src: entry.sources.map((source) => describe(source.node)),
      });
    }
  }).observe({ type: "layout-shift", buffered: true });
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      window.__lcp = entry.startTime;
    }
  }).observe({ type: "largest-contentful-paint", buffered: true });

  const shown = (element: Element) =>
    !element.closest("[data-skeleton]") &&
    element.getClientRects().length > 0 &&
    getComputedStyle(element).visibility !== "hidden";

  const firstShown = (target: Target) =>
    [...document.querySelectorAll(target.selector)].find(
      (element) =>
        shown(element) &&
        (target.text === undefined ||
          (element.textContent ?? "").includes(target.text))
    ) ?? null;

  const busyShown = (busy: string) =>
    [...document.querySelectorAll(busy)].some(
      (element) => element.getClientRects().length > 0
    );

  window.__perfArm = (target, busy) => {
    window.__perfStop();
    window.__cls = 0;
    window.__shifts = [];
    const before = firstShown(target);
    const beforeText = before?.textContent ?? null;
    const run: InteractionRun = {
      busyFrames: 0,
      frames: 0,
      inputAt: null,
      paintAt: null,
    };
    window.__perfRun = run;
    let stopped = false;
    let matched = false;
    const onInput = (event: Event) => {
      if (event.isTrusted && run.inputAt === null) {
        run.inputAt = event.timeStamp;
      }
    };
    const inputs = ["keydown", "pointerdown", "mousedown"] as const;
    for (const type of inputs) {
      window.addEventListener(type, onInput, { capture: true });
    }
    const afterPaint = () => {
      const channel = new MessageChannel();
      channel.port1.onmessage = () => {
        run.paintAt = performance.now();
      };
      channel.port2.postMessage(0);
    };
    const isResult = () => {
      const now = firstShown(target);
      return (
        now !== null &&
        (now !== before || (now.textContent ?? null) !== beforeText)
      );
    };
    const count = () => {
      run.frames += 1;
      if (busyShown(busy)) {
        run.busyFrames += 1;
      }
      if (!matched && isResult()) {
        matched = true;
        afterPaint();
      }
    };
    const frame = () => {
      if (stopped) {
        return;
      }
      if (run.inputAt !== null) {
        count();
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    window.__perfStop = () => {
      stopped = true;
      for (const type of inputs) {
        window.removeEventListener(type, onInput, { capture: true });
      }
    };
  };
};
