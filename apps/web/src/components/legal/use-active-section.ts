import { useEffect, useState } from "react";

export interface SectionAnchor {
  readonly heading: string;
  readonly id: string;
}

const READING_BAND = "-96px 0px -66% 0px";

export function useActiveSection(anchors: readonly SectionAnchor[]) {
  const [active, setActive] = useState(anchors[0]?.id);
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const entered = entries.find((entry) => entry.isIntersecting);
        if (entered) {
          setActive(entered.target.id);
        }
      },
      { rootMargin: READING_BAND }
    );
    for (const { id } of anchors) {
      const section = document.getElementById(id);
      if (section) {
        observer.observe(section);
      }
    }
    return () => observer.disconnect();
  }, [anchors]);
  return active;
}
