import { observeResize } from "@avazal/ui/lib/observe-resize";
import { useLayoutEffect, useState } from "react";
import type { TabFit } from "@/chat/conversation-tabs";

const widthOf = (element: Element | null | undefined) =>
  element?.getBoundingClientRect().width ?? 0;

const readFit = (
  nav: HTMLElement,
  ruler: HTMLElement,
  trailing: HTMLElement | null
): TabFit => {
  const style = getComputedStyle(nav);
  const gap = Number.parseFloat(style.columnGap) || 0;
  const add = widthOf(trailing);
  const widths = new Map(
    [...ruler.querySelectorAll<HTMLElement>("[data-tab-key]")].map(
      (element) => [element.dataset.tabKey ?? "", widthOf(element)] as const
    )
  );
  return {
    available:
      nav.clientWidth -
      Number.parseFloat(style.paddingLeft) -
      Number.parseFloat(style.paddingRight) -
      (add > 0 ? add + gap : 0),
    gap,
    more: widthOf(ruler.querySelector("[data-tab-more]")),
    widths,
  };
};

export function useTabFit(content: string) {
  const [nav, setNav] = useState<HTMLElement | null>(null);
  const [ruler, setRuler] = useState<HTMLElement | null>(null);
  const [trailing, setTrailing] = useState<HTMLElement | null>(null);
  const [fit, setFit] = useState<TabFit | null>(null);
  useLayoutEffect(() => {
    if (!(nav && ruler && content)) {
      return;
    }
    const measure = () => setFit(readFit(nav, ruler, trailing));
    const targets = [nav, ruler, trailing].filter(
      (element): element is HTMLElement => element !== null
    );
    const stop = observeResize(targets, measure);
    measure();
    return stop;
  }, [content, nav, ruler, trailing]);
  return { fit, nav: setNav, ruler: setRuler, trailing: setTrailing };
}
