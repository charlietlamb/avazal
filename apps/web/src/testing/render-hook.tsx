import { Window } from "happy-dom";
import { act, type ReactNode, useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";

const DOM_CLASSES = [
  "Element",
  "HTMLElement",
  "HTMLInputElement",
  "Node",
  "ResizeObserver",
  "Text",
] as const;

const GLOBALS = [
  "window",
  "document",
  "IS_REACT_ACT_ENVIRONMENT",
  ...DOM_CLASSES,
] as const;

export const withDom = async <A,>(
  run: (window: Window) => Promise<A>
): Promise<A> => {
  const window = new Window({ url: "http://localhost/" });
  const previous = GLOBALS.map((name) =>
    Object.getOwnPropertyDescriptor(globalThis, name)
  );
  const install = [
    window,
    window.document,
    true,
    ...DOM_CLASSES.map((name) => window[name]),
  ];
  for (const [index, name] of GLOBALS.entries()) {
    Object.defineProperty(globalThis, name, {
      configurable: true,
      value: install[index],
    });
  }
  try {
    return await run(window);
  } finally {
    for (const [index, name] of GLOBALS.entries()) {
      const descriptor = previous[index];
      if (descriptor === undefined) {
        Reflect.deleteProperty(globalThis, name);
      } else {
        Object.defineProperty(globalThis, name, descriptor);
      }
    }
    await window.happyDOM.abort();
  }
};

interface ProbeProps<A> {
  readonly hook: () => A;
  readonly onValue: (value: A) => void;
}

function Probe<A>({ hook, onValue }: ProbeProps<A>) {
  const value = hook();
  useLayoutEffect(() => {
    onValue(value);
  }, [onValue, value]);
  return null;
}

const inAct = (run: () => void): Promise<void> =>
  act(() => {
    run();
    return Promise.resolve();
  });

export interface RenderedHook<A> {
  readonly current: () => A;
  readonly rerender: () => Promise<void>;
  readonly unmount: () => Promise<void>;
}

export const renderHook = async <A,>(
  hook: () => A,
  wrap: (children: ReactNode) => ReactNode = (children) => children
): Promise<RenderedHook<A>> => {
  let latest: { readonly value: A } | null = null;
  const root = createRoot(document.createElement("div"));
  const render = () =>
    inAct(() =>
      root.render(
        wrap(
          <Probe
            hook={hook}
            onValue={(value) => {
              latest = { value };
            }}
          />
        )
      )
    );
  await render();
  return {
    current: () => {
      if (latest === null) {
        throw new Error("The hook has not rendered.");
      }
      return latest.value;
    },
    rerender: render,
    unmount: () => inAct(() => root.unmount()),
  };
};
