import { useEffect, useState } from "react";

const CATCH_UP_MS = 300;

export function useSmoothText(text: string, streaming: boolean) {
  const [shown, setShown] = useState(text.length);

  useEffect(() => {
    if (!streaming) {
      return;
    }
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const elapsed = now - last;
      last = now;
      setShown((current) =>
        current >= text.length
          ? text.length
          : Math.min(
              text.length,
              current +
                Math.max(
                  1,
                  Math.ceil(((text.length - current) * elapsed) / CATCH_UP_MS)
                )
            )
      );
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [streaming, text]);

  return streaming ? text.slice(0, shown) : text;
}
