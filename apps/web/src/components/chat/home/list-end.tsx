import { useEffect, useRef } from "react";

export function ListEnd({
  onReach,
}: {
  readonly onReach: (() => void) | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (element === null || onReach === null) {
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          onReach();
        }
      },
      { rootMargin: "400px 0px" }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [onReach]);
  return <div aria-hidden className="h-px" ref={ref} />;
}
