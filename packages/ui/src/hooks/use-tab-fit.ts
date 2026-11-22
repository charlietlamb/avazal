import {
  fitTabRow,
  type TabFit,
  tabRow,
} from "@avazal/ui/lib/tabs/tab-row";
import { observeResize } from "@avazal/ui/lib/state/observe-resize";
import { useLayoutEffect, useState } from "react";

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

export function useTabFit<Entry extends { readonly key: string }>(
  entries: readonly Entry[],
  active: string,
  content: string
) {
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
  return {
    fitted: fit !== null,
    nav: setNav,
    row:
      fit === null
        ? tabRow(entries, active)
        : fitTabRow(entries, active, fit),
    ruler: setRuler,
    trailing: setTrailing,
  };
}
