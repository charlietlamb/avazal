import { useEffect, useState } from "react";

export function useDemoTyping(
  text: string,
  running: boolean,
  interval: number
) {
  const [length, setLength] = useState(0);
  const complete = length >= text.length;

  useEffect(() => {
    if (!running || complete) {
      return;
    }
    const tick = () => {
      if (!document.hidden) {
        setLength((value) => Math.min(value + 1, text.length));
      }
    };
    const timer = window.setInterval(tick, interval);
    return () => window.clearInterval(timer);
  }, [complete, interval, running, text.length]);

  return text.slice(0, length);
}
