import { useCallback, useState } from "react";

export function useScrolledPast() {
  const [past, setPast] = useState(false);
  const ref = useCallback((element: Element | null) => {
    if (element === null) {
      return;
    }
    const observer = new IntersectionObserver(([entry]) =>
      setPast(entry !== undefined && !entry.isIntersecting)
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, past] as const;
}
