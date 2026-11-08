import { type RefObject, useEffect, useState } from "react";

const IDLE_AFTER_MS = 2000;

export function usePointerActivity(target: RefObject<HTMLElement | null>) {
  const [activity, setActivity] = useState({ over: false, idle: false });
  useEffect(() => {
    const element = target.current;
    if (element === null) {
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const move = () => {
      clearTimeout(timer);
      setActivity({ over: true, idle: false });
      timer = setTimeout(
        () => setActivity({ over: true, idle: true }),
        IDLE_AFTER_MS
      );
    };
    const leave = () => {
      clearTimeout(timer);
      setActivity({ over: false, idle: false });
    };
    element.addEventListener("pointermove", move);
    element.addEventListener("pointerleave", leave);
    return () => {
      clearTimeout(timer);
      element.removeEventListener("pointermove", move);
      element.removeEventListener("pointerleave", leave);
    };
  }, [target]);
  return activity;
}
