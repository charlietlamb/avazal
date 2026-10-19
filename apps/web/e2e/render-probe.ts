import type { Page } from "@playwright/test";

interface ProbeWindow {
  __renders?: Map<string, number>;
}

export const recordRenders = (page: Page) =>
  page.addInitScript(() => {
    const store = window as ProbeWindow;
    store.__renders = new Map();
    const FUNCTION_COMPONENT = 0;
    const FORWARD_REF = 11;
    const MEMO = 14;
    const SIMPLE_MEMO = 15;
    const COMPONENT_TAGS = new Set([
      FUNCTION_COMPONENT,
      FORWARD_REF,
      MEMO,
      SIMPLE_MEMO,
    ]);
    interface Fiber {
      alternate: Fiber | null;
      child: Fiber | null;
      elementType: { displayName?: string; name?: string } | null;
      flags: number;
      sibling: Fiber | null;
      tag: number;
      type: { displayName?: string; name?: string } | null;
    }
    const nameOf = (fiber: Fiber) =>
      fiber.type?.displayName ??
      fiber.type?.name ??
      fiber.elementType?.name ??
      "Anonymous";
    const performedWork = (fiber: Fiber) => fiber.flags % 2 === 1;
    const rendered = (fiber: Fiber) =>
      COMPONENT_TAGS.has(fiber.tag) &&
      fiber.alternate !== null &&
      performedWork(fiber);
    const count = (name: string) =>
      store.__renders?.set(name, (store.__renders.get(name) ?? 0) + 1);
    const children = (fiber: Fiber) =>
      fiber.alternate !== null && fiber.child === fiber.alternate.child
        ? null
        : fiber.child;
    const visit = (root: Fiber | null) => {
      const stack: Fiber[] = root ? [root] : [];
      for (let fiber = stack.pop(); fiber; fiber = stack.pop()) {
        if (rendered(fiber)) {
          count(nameOf(fiber));
        }
        if (fiber.sibling) {
          stack.push(fiber.sibling);
        }
        const child = children(fiber);
        if (child) {
          stack.push(child);
        }
      }
    };
    let id = 0;
    Object.defineProperty(window, "__REACT_DEVTOOLS_GLOBAL_HOOK__", {
      configurable: true,
      value: {
        supportsFiber: true,
        renderers: new Map(),
        inject: () => {
          id += 1;
          return id;
        },
        onScheduleFiberRoot: () => undefined,
        onCommitFiberRoot: (_id: number, root: { current: Fiber | null }) =>
          visit(root.current),
        onCommitFiberUnmount: () => undefined,
        onPostCommitFiberRoot: () => undefined,
        checkDCE: () => undefined,
      },
    });
  });

export const takeRenders = (page: Page): Promise<Record<string, number>> =>
  page.evaluate(() => {
    const store = window as ProbeWindow;
    const counts = Object.fromEntries(store.__renders ?? []);
    store.__renders?.clear();
    return counts;
  });

export const totalRenders = (counts: Record<string, number>) =>
  Object.values(counts).reduce((total, count) => total + count, 0);

export interface Arrival {
  readonly absent?: string;
  readonly present: string;
}

export const timeUntil = async (
  page: Page,
  trigger: () => Promise<unknown>,
  { present, absent }: Arrival
) => {
  await trigger();
  const handle = await page.waitForFunction(
    ([wanted, unwanted]) =>
      document.querySelector(wanted) !== null &&
      (unwanted === "" || document.querySelector(unwanted) === null) &&
      performance.now() -
        ((window as { __timeStart?: number }).__timeStart ?? 0),
    [present, absent ?? ""] as const,
    { polling: "raf" }
  );
  return (await handle.jsonValue()) as number;
};

export const scriptingMs = async (
  page: Page,
  action: () => Promise<unknown>
) => {
  const session = await page.context().newCDPSession(page);
  await session.send("Performance.enable");
  const read = async () => {
    const { metrics } = await session.send("Performance.getMetrics");
    return (
      (metrics.find((metric) => metric.name === "ScriptDuration")?.value ?? 0) *
      1000
    );
  };
  const before = await read();
  await action();
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => setTimeout(resolve, 0))
      )
  );
  const after = await read();
  await session.detach();
  return after - before;
};
