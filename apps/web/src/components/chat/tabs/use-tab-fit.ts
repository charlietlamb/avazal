import { observeResize } from "@avazal/ui/lib/state/observe-resize";
import { useLayoutEffect, useState } from "react";
import type { TabFit } from "@/chat/channels/conversation-tabs";

const widthOf = (element: Element | null | undefined) =>
  element?.getBoundingClientRect().width ?? 0;

const readFit = (
  nav: HTMLElement,
  ruler: HTMLElement,
  trailing: HTMLElement | null
): TabFit => {
  const outer = getComputedStyle(nav);
  const track = getComputedStyle(ruler);
  const add = widthOf(trailing);
  const widths = new Map(
    [...ruler.querySelectorAll<HTMLElement>("[data-tab-key]")].map(
      (element) => [element.dataset.tabKey ?? "", widthOf(element)] as const
    )
  );
  const inset = (style: CSSStyleDeclaration) =>
    Number.parseFloat(style.paddingLeft) +
    Number.parseFloat(style.paddingRight);
  return {
    available:
      nav.clientWidth -
      inset(outer) -
      inset(track) -
      (add > 0 ? add + (Number.parseFloat(outer.columnGap) || 0) : 0),
    gap: Number.parseFloat(track.columnGap) || 0,
    more: widthOf(ruler.querySelector("[data-tab-more]")),
    widths,
  };
};

const sameFit = (left: TabFit, right: TabFit) =>
  left.available === right.available &&
  left.gap === right.gap &&
  left.more === right.more &&
  left.widths.size === right.widths.size &&
  [...left.widths].every(([key, width]) => right.widths.get(key) === width);

const knownFits = new Map<string, TabFit>();

interface Measured {
  readonly content: string;
  readonly fit: TabFit;
}

export function useTabFit(content: string) {
  const [nav, setNav] = useState<HTMLElement | null>(null);
  const [ruler, setRuler] = useState<HTMLElement | null>(null);
  const [trailing, setTrailing] = useState<HTMLElement | null>(null);
  const [measured, setMeasured] = useState<Measured | null>(null);
  const fit =
    measured?.content === content
      ? measured.fit
      : (knownFits.get(content) ?? null);
  useLayoutEffect(() => {
    if (!(nav && ruler && content)) {
      return;
    }
    const measure = () => {
      const next = readFit(nav, ruler, trailing);
      knownFits.set(content, next);
      setMeasured((current) =>
        current?.content === content && sameFit(current.fit, next)
          ? current
          : { content, fit: next }
      );
    };
    const targets = [nav, ruler, trailing].filter(
      (element): element is HTMLElement => element !== null
    );
    const stop = observeResize(targets, measure);
    if (!knownFits.has(content)) {
      measure();
    }
    return stop;
  }, [content, nav, ruler, trailing]);
  return { fit, nav: setNav, ruler: setRuler, trailing: setTrailing };
}
