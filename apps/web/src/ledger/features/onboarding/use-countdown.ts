import { useEffect, useEffectEvent } from "react";

export function useCountdown(seconds: number | undefined, onDone: () => void) {
  const done = useEffectEvent(onDone);
  useEffect(() => {
    if (seconds === undefined) {
      return;
    }
    const timer = setTimeout(done, seconds * 1000);
    return () => clearTimeout(timer);
  }, [seconds]);
}
