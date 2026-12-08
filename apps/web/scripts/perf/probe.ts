export const BUSY = '[data-skeleton], [aria-busy="true"], .animate-pulse';

export interface Target {
  readonly absent?: true;
  readonly committed?: true;
  readonly selector: string;
  readonly text?: string;
}

interface Shift {
  readonly src: string[];
  readonly t: number;
  readonly v: number;
}

interface InteractionRun {
  actAt: number | null;
  busyFrames: number;
  commitAt: number | null;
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
    for (const entry of list.getEntries()) {
      if (
        !("value" in entry) ||
        typeof entry.value !== "number" ||
        !("sources" in entry) ||
        !Array.isArray(entry.sources)
      ) {
        continue;
      }
      window.__cls += entry.value;
      window.__shifts.push({
        t: Math.round(entry.startTime),
        v: Number(entry.value.toFixed(4)),
        src: entry.sources.map((source: unknown) =>
          describe(
            typeof source === "object" &&
              source !== null &&
              "node" in source &&
              source.node instanceof Node
              ? source.node
              : undefined
          )
        ),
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
      actAt: null,
      busyFrames: 0,
      commitAt: null,
      frames: 0,
      inputAt: null,
      paintAt: null,
    };
    window.__perfRun = run;
    let stopped = false;
    let matched = false;
    const onInput = (event: Event) => {
      if (!event.isTrusted) {
        return;
      }
      if (run.inputAt === null) {
        run.inputAt = event.timeStamp;
      }
      if (
        run.actAt === null &&
        (event.type === "click" ||
          event.type === "keydown" ||
          event.type === "wheel")
      ) {
        run.actAt = event.timeStamp;
      }
    };
    const inputs = [
      "keydown",
      "pointerdown",
      "mousedown",
      "click",
      "wheel",
    ] as const;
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
      if (target.absent) {
        return now === null;
      }
      return (
        now !== null &&
        (now !== before || (now.textContent ?? null) !== beforeText)
      );
    };
    const present = () =>
      target.absent
        ? firstShown(target) === null
        : [...document.querySelectorAll(target.selector)].some(
            (element) =>
              (element !== before || element.textContent !== beforeText) &&
              !element.closest("[data-skeleton]") &&
              (target.text === undefined ||
                (element.textContent ?? "").includes(target.text))
          );
    const commits = new MutationObserver(() => {
      if (run.inputAt !== null && run.commitAt === null && present()) {
        run.commitAt = performance.now();
        commits.disconnect();
      }
    });
    commits.observe(document.documentElement, {
      attributes: true,
      characterData: true,
      childList: true,
      subtree: true,
    });
    const count = () => {
      run.frames += 1;
      if (busyShown(busy)) {
        run.busyFrames += 1;
      }
      if (
        !matched &&
        (isResult() || (target.committed && run.commitAt !== null))
      ) {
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
      commits.disconnect();
      for (const type of inputs) {
        window.removeEventListener(type, onInput, { capture: true });
      }
    };
  };
};
