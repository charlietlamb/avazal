import { useEffect, useRef, useState } from "react";
import { pickActiveSection } from "@/components/legal/pick-active-section";

export interface SectionAnchor {
  readonly heading: string;
  readonly id: string;
}

const BOTTOM_SLACK = 2;

const readActive = (anchors: readonly SectionAnchor[]) => {
  const root = document.documentElement;
  const index = pickActiveSection({
    atBottom: scrollY + innerHeight >= root.scrollHeight - BOTTOM_SLACK,
    tops: anchors.map(
      ({ id }) =>
        document.getElementById(id)?.getBoundingClientRect().top ??
        Number.POSITIVE_INFINITY
    ),
  });
  return anchors[index]?.id;
};

export function useActiveSection(anchors: readonly SectionAnchor[]) {
  const [active, setActive] = useState(anchors[0]?.id);
  const pinned = useRef(false);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!pinned.current) {
          setActive(readActive(anchors));
        }
      });
    };
    const release = () => {
      pinned.current = false;
    };
    update();
    addEventListener("scroll", update, { passive: true });
    addEventListener("resize", update, { passive: true });
    addEventListener("scrollend", release);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("scroll", update);
      removeEventListener("resize", update);
      removeEventListener("scrollend", release);
    };
  }, [anchors]);

  const select = (id: string) => {
    pinned.current = true;
    setActive(id);
  };

  return { active, select };
}
