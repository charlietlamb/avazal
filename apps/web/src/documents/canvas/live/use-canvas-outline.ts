import { type RefObject, useEffect, useState } from "react";

interface Section {
  readonly element: HTMLElement;
  readonly key: number;
  readonly label: string;
  readonly level: number;
}

export function useCanvasOutline(
  scrollRef: RefObject<HTMLDivElement | null>,
  enabled: boolean
) {
  const [outline, setOutline] = useState<{
    sections: Section[];
    active: number;
    scrollable: boolean;
  }>({ sections: [], active: 0, scrollable: false });
  useEffect(() => {
    const root = scrollRef.current;
    if (!(root && enabled)) {
      return;
    }
    const keys = new WeakMap<HTMLElement, number>();
    let nextKey = 0;
    let frame = 0;
    const update = () => {
      frame = 0;
      const elements = Array.from(
        root.querySelectorAll<HTMLElement>("h1, h2, h3, h4, h5, h6")
      );
      const sections = elements.map((element) => {
        if (!keys.has(element)) {
          keys.set(element, nextKey);
          nextKey += 1;
        }
        return {
          key: keys.get(element) ?? 0,
          element,
          label: element.textContent.trim() || "Untitled section",
          level: Number(element.tagName.slice(1)),
        };
      });
      const threshold = root.getBoundingClientRect().top + 100;
      let active = 0;
      for (const [index, element] of elements.entries()) {
        if (element.getBoundingClientRect().top <= threshold) {
          active = index;
        }
      }
      if (
        root.scrollTop > 0 &&
        root.scrollTop + root.clientHeight >= root.scrollHeight - 2
      ) {
        active = Math.max(0, sections.length - 1);
      }
      const scrollable = root.scrollHeight > root.clientHeight + 1;
      setOutline((previous) =>
        previous.active === active &&
        previous.scrollable === scrollable &&
        previous.sections.length === sections.length &&
        previous.sections.every(
          (section, index) =>
            section.element === sections[index]?.element &&
            section.label === sections[index]?.label &&
            section.level === sections[index]?.level
        )
          ? previous
          : { sections, active, scrollable }
      );
    };
    const schedule = () => {
      if (!frame) {
        frame = requestAnimationFrame(update);
      }
    };
    const mutations = new MutationObserver(schedule);
    mutations.observe(root, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    const resize = new ResizeObserver(schedule);
    resize.observe(root);
    if (root.firstElementChild) {
      resize.observe(root.firstElementChild);
    }
    root.addEventListener("scroll", schedule, { passive: true });
    schedule();
    return () => {
      mutations.disconnect();
      resize.disconnect();
      root.removeEventListener("scroll", schedule);
      cancelAnimationFrame(frame);
    };
  }, [scrollRef, enabled]);
  return outline;
}
