import { useState } from "react";

const STEPS: Readonly<Record<string, number>> = { ArrowDown: 1, ArrowUp: -1 };

export const useListCursor = () => {
  const [cursor, setCursor] = useState({ query: "", active: 0 });
  const setQuery = (query: string) => setCursor({ query, active: 0 });
  const setActive = (active: number) =>
    setCursor((current) => ({ ...current, active }));
  const onKey = (key: string, count: number) => {
    const step = STEPS[key];
    if (step === undefined) {
      return false;
    }
    setCursor((current) => ({
      ...current,
      active: Math.max(0, Math.min(current.active + step, count - 1)),
    }));
    return true;
  };
  return { ...cursor, onKey, setActive, setQuery };
};
