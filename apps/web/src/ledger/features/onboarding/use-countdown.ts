import { useEffect, useEffectEvent } from "react";

export function useCountdown(seconds: number, onDone: () => void) {
  const done = useEffectEvent(onDone);
  useEffect(() => {
    const timer = setTimeout(done, seconds * 1000);
    return () => clearTimeout(timer);
  }, [seconds]);
}
