import { useState } from "react";

export function useToggleSet<T>(initial: Iterable<T> = []) {
  const [set, setSet] = useState<ReadonlySet<T>>(() => new Set(initial));
  const toggle = (value: T, on = !set.has(value)) =>
    setSet((current) => {
      const next = new Set(current);
      if (on) {
        next.add(value);
      } else {
        next.delete(value);
      }
      return next;
    });
  return { set, toggle, clear: () => setSet(new Set()) };
}
