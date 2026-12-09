import { useReducedMotion } from "@avazal/ui/hooks/use-reduced-motion";
import { type RefObject, useEffect, useState } from "react";
import {
  DEMO_ASKS,
  type DemoAsk,
} from "@/components/landing/inbox-demo/inbox-demo-data";

export type DemoStage = "waiting" | "replied" | "resolved";

export interface DemoRow {
  readonly ask: DemoAsk;
  readonly key: string;
  readonly stage: DemoStage;
  readonly unread: boolean;
}

export interface DemoState {
  readonly pressed: boolean;
  readonly rows: readonly DemoRow[];
  readonly selected: string;
}

interface Step {
  readonly after: number;
  readonly apply: (state: DemoState) => DemoState;
}

const row = (ask: DemoAsk, key = ask.id): DemoRow => ({
  ask,
  key,
  stage: "waiting",
  unread: key !== ask.id,
});

const FIRST: DemoState = {
  pressed: false,
  rows: DEMO_ASKS.map((ask) => row(ask)),
  selected: DEMO_ASKS[0].id,
};

const update = (
  state: DemoState,
  key: string,
  change: Partial<DemoRow>
): DemoState => ({
  ...state,
  rows: state.rows.map((item) =>
    item.key === key ? { ...item, ...change } : item
  ),
});

const arrive = (state: DemoState, ask: DemoAsk, key: string): DemoState => ({
  ...state,
  rows: [row(ask, key), ...state.rows],
});

const open = (state: DemoState, key: string): DemoState => ({
  ...update(state, key, { unread: false }),
  selected: key,
});

const leave = (state: DemoState, key: string): DemoState => {
  const index = state.rows.findIndex((item) => item.key === key);
  const next = state.rows[index + 1] ?? state.rows[index - 1];
  return {
    ...state,
    rows: state.rows.filter((item) => item.key !== key),
    pressed: false,
    selected: state.selected === key ? (next?.key ?? key) : state.selected,
  };
};

const press = (key: string, wait: number): readonly Step[] => [
  { after: wait, apply: (state) => ({ ...state, pressed: true }) },
  { after: 120, apply: (state) => leave(state, key) },
];

const settle = (key: string, wait: number): readonly Step[] => [
  { after: wait, apply: (state) => update(state, key, { stage: "replied" }) },
  { after: 700, apply: (state) => update(state, key, { stage: "resolved" }) },
  { after: 2000, apply: (state) => leave(state, key) },
];

const cycle = (turn: number): readonly Step[] => {
  const key = (ask: DemoAsk) => (turn === 0 ? ask.id : `${ask.id}-${turn}`);
  const [customer, security, hiring, release, payment] = DEMO_ASKS;
  const focus = (ask: DemoAsk, after: number): Step => ({
    after,
    apply: (state) => open(state, key(ask)),
  });
  const returning = (ask: DemoAsk, after: number): Step => ({
    after,
    apply: (state) =>
      arrive(state, { ...ask, age: "now" }, `${ask.id}-${turn + 1}`),
  });
  return [
    focus(customer, turn === 0 ? 1200 : 1700),
    ...settle(key(customer), 4200),
    focus(security, 850),
    ...press(key(security), 3200),
    returning(customer, 900),
    focus(hiring, 700),
    returning(security, 1500),
    ...press(key(hiring), 2000),
    focus(release, 850),
    returning(hiring, 1200),
    ...press(key(release), 2300),
    focus(payment, 850),
    returning(release, 900),
    ...press(key(payment), 2600),
    returning(payment, 1600),
  ];
};

export function useInboxDemo(frame: RefObject<HTMLElement | null>) {
  const [state, setState] = useState(FIRST);
  const still = useReducedMotion();

  useEffect(() => {
    const root = frame.current;
    if (!root || still) {
      return;
    }
    let current = FIRST;
    let turn = 0;
    let steps = cycle(turn);
    let index = 0;
    let visible = false;
    let hovered = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let due = 0;
    let remaining: number | undefined;

    const run = (step: Step) => {
      current = step.apply(current);
      setState(current);
      index += 1;
      if (index === steps.length) {
        turn += 1;
        steps = cycle(turn);
        index = 0;
      }
    };
    const schedule = () => {
      if (!visible || hovered || document.hidden) {
        if (timer !== undefined) {
          clearTimeout(timer);
          timer = undefined;
          remaining = Math.max(0, due - performance.now());
        }
        return;
      }
      const step = steps[index];
      if (timer !== undefined || step === undefined) {
        return;
      }
      const delay = remaining ?? step.after;
      due = performance.now() + delay;
      timer = setTimeout(() => {
        timer = undefined;
        remaining = undefined;
        run(step);
        schedule();
      }, delay);
    };
    const hover = (event: PointerEvent) => {
      hovered = event.type === "pointerenter" && event.pointerType === "mouse";
      schedule();
    };

    const seen = new IntersectionObserver(
      ([entry]) => {
        visible = (entry?.intersectionRatio ?? 0) >= 0.35;
        schedule();
      },
      { threshold: 0.35 }
    );
    seen.observe(root);
    root.addEventListener("pointerenter", hover);
    root.addEventListener("pointerleave", hover);
    document.addEventListener("visibilitychange", schedule);
    return () => {
      clearTimeout(timer);
      seen.disconnect();
      root.removeEventListener("pointerenter", hover);
      root.removeEventListener("pointerleave", hover);
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [frame, still]);

  return still ? FIRST : state;
}
