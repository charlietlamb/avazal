import { type RefObject, useEffect, useState } from "react";

const FRAMES_AFTER_FIRST_DRAW = 2;

const drawn = (root: HTMLElement | null) =>
  (root?.querySelector("canvas")?.width ?? 0) > 0;

export function useShaderPainted(
  root: RefObject<HTMLElement | null>,
  mounted: boolean
) {
  const [painted, setPainted] = useState(false);

  useEffect(() => {
    if (!mounted) {
      return;
    }
    let settled = 0;
    let handle = 0;
    const wait = () => {
      settled = drawn(root.current) ? settled + 1 : 0;
      if (settled > FRAMES_AFTER_FIRST_DRAW) {
        setPainted(true);
        return;
      }
      handle = requestAnimationFrame(wait);
    };
    handle = requestAnimationFrame(wait);
    return () => cancelAnimationFrame(handle);
  }, [mounted, root]);

  return painted;
}
