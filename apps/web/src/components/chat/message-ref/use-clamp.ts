import { useLayoutEffect, useRef, useState } from "react";

const overflowing = (node: HTMLElement) =>
  node.scrollHeight > node.clientHeight + 1;

export function useClamp() {
  const ref = useRef<HTMLDivElement>(null);
  const [clamp, setClamp] = useState({ expanded: false, overflows: false });
  useLayoutEffect(() => {
    const node = ref.current;
    if (node === null) {
      return;
    }
    const sync = () =>
      setClamp((current) =>
        current.expanded
          ? current
          : { ...current, overflows: overflowing(node) }
      );
    const observer = new ResizeObserver(sync);
    observer.observe(node);
    for (const child of node.children) {
      observer.observe(child);
    }
    sync();
    return () => observer.disconnect();
  }, []);
  const toggle = () =>
    setClamp((current) => ({ ...current, expanded: !current.expanded }));
  return { ...clamp, ref, toggle };
}
