import type { Page } from "@playwright/test";

export type Until =
  | { readonly kind: "shown"; readonly selector: string }
  | { readonly kind: "gone"; readonly selector: string }
  | { readonly kind: "text"; readonly selector: string; readonly text: string }
  | { readonly kind: "changed"; readonly selector: string }
  | {
      readonly kind: "count";
      readonly selector: string;
      readonly count: number;
    }
  | { readonly kind: "attr"; readonly selector: string; readonly attr: string }
  | { readonly kind: "focus"; readonly selector: string };

export interface Timing {
  readonly commits: number;
  readonly ms: number;
  readonly renders: number;
  readonly top: readonly (readonly [string, number])[];
}

interface Probe {
  arm: (until: Until) => void;
  result: () => Timing | null;
}

/* Before the app loads: a React DevTools hook that tallies the components
   each commit rendered, so a timing also says how much React redid. */
export const installLatencyProbe = (page: Page) =>
  page.addInitScript(() => {
    interface Fiber {
      alternate: Fiber | null;
      child: Fiber | null;
      flags: number;
      sibling: Fiber | null;
      type: unknown;
    }
    interface Window {
      __latency?: Probe;
    }
    interface Probe {
      arm: (until: unknown) => void;
      result: () => unknown;
    }
    let counting = false;
    let commits = 0;
    let tally = new Map<string, number>();
    const nameOf = (fiber: Fiber) => {
      const type = fiber.type as
        | { displayName?: string; name?: string }
        | string
        | null;
      return type === null || typeof type !== "function"
        ? null
        : (type.displayName ?? type.name ?? "?");
    };
    const walk = (fiber: Fiber | null, parent: Fiber) => {
      if (
        parent.alternate !== null &&
        parent.child === parent.alternate.child
      ) {
        return;
      }
      for (let node = fiber; node !== null; node = node.sibling) {
        const name = nameOf(node);
        if (name !== null && (node.flags & 1) !== 0) {
          tally.set(name, (tally.get(name) ?? 0) + 1);
        }
        walk(node.child, node);
      }
    };
    Object.assign(window, {
      __REACT_DEVTOOLS_GLOBAL_HOOK__: {
        supportsFiber: true,
        renderers: new Map(),
        inject: () => 1,
        onCommitFiberRoot: (_id: number, root: { current: Fiber }) => {
          if (counting) {
            commits += 1;
            walk(root.current.child, root.current);
          }
        },
        onCommitFiberUnmount: () => undefined,
        onPostCommitFiberRoot: () => undefined,
        checkDCE: () => undefined,
      },
    });
    let outcome: unknown = null;
    (window as Window).__latency = {
      arm: (raw) => {
        const until = raw as {
          kind: string;
          selector: string;
          text?: string;
          count?: number;
          attr?: string;
        };
        outcome = null;
        const at = () => document.querySelector<HTMLElement>(until.selector);
        const before = at()?.textContent ?? null;
        const focused = document.activeElement;
        const met = () => {
          const node = at();
          switch (until.kind) {
            case "shown":
              return node !== null && node.getClientRects().length > 0;
            case "gone":
              return node === null || node.getClientRects().length === 0;
            case "text":
              return (node?.textContent ?? "").includes(until.text ?? "");
            case "changed":
              return node !== null && node.textContent !== before;
            case "count":
              return (
                document.querySelectorAll(until.selector).length === until.count
              );
            case "attr":
              return node?.hasAttribute(until.attr ?? "") === true;
            default:
              return (
                document.activeElement !== focused &&
                document.activeElement?.matches(until.selector) === true
              );
          }
        };
        let start = 0;
        const begin = () => {
          if (start === 0) {
            start = performance.now();
            commits = 0;
            tally = new Map();
            counting = true;
            requestAnimationFrame(watch);
          }
        };
        for (const type of ["pointerdown", "keydown"]) {
          document.addEventListener(type, begin, { capture: true, once: true });
        }
        const watch = () => {
          if (met()) {
            counting = false;
            outcome = {
              ms: performance.now() - start,
              commits,
              renders: [...tally.values()].reduce((sum, n) => sum + n, 0),
              top: [...tally.entries()]
                .sort((left, right) => right[1] - left[1])
                .slice(0, 14),
            };
            return;
          }
          if (performance.now() - start < 5000) {
            requestAnimationFrame(watch);
          } else {
            counting = false;
            outcome = {
              ms: Number.POSITIVE_INFINITY,
              commits,
              renders: 0,
              top: [],
            };
          }
        };
      },
      result: () => outcome,
    };
  });

const probe = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { __latency: Probe }).__latency.result()
  );

/* Time from the input `act` sends to the first frame showing `until`. */
export const timeTo = async (
  page: Page,
  until: Until,
  act: () => Promise<unknown>
): Promise<Timing> => {
  await page.evaluate(
    (raw) => (window as unknown as { __latency: Probe }).__latency.arm(raw),
    until
  );
  await act();
  for (let tries = 0; tries < 120; tries += 1) {
    const result = await probe(page);
    if (result !== null) {
      return result;
    }
    await page.waitForTimeout(50);
  }
  return { ms: Number.POSITIVE_INFINITY, commits: 0, renders: 0, top: [] };
};
