import { observeResize } from "@avazal/ui/lib/observe-resize";
import { useCallback, useState } from "react";

export function useMeasuredWidth() {
  const [width, setWidth] = useState(0);
  const measure = useCallback((node: HTMLElement | null) => {
    if (node === null) {
      return;
    }
    const update = () => setWidth(node.clientWidth);
    update();
    return observeResize([node], update);
  }, []);
  return { measure, width };
}
