import { useRouter } from "@tanstack/react-router";
import { useEffect, useEffectEvent } from "react";
import { desktop } from "@/lib/desktop";
import {
  resolveTabKey,
  runsOnWeb,
  stepIndex,
  type TabKeyAction,
} from "@/lib/tab-keys";
import { useReopenTab } from "@/tabs/use-reopen-tab";
import { useTabActions } from "@/tabs/use-tab-actions";

const stripOf = () => document.querySelector<HTMLElement>("[data-tab-strip]");

const currentIn = (strip: HTMLElement) =>
  [...strip.querySelectorAll("[aria-current=page]")].at(-1) ?? null;

const tabsOf = (strip: HTMLElement) => [
  ...strip.querySelectorAll<HTMLAnchorElement>("a[href]"),
];

const selectTab = (strip: HTMLElement, index: number | "last") => {
  const tabs = tabsOf(strip);
  const tab = index === "last" ? tabs.at(-1) : tabs[index];
  tab?.click();
  return tab !== undefined;
};

const stepTab = (strip: HTMLElement, by: 1 | -1) => {
  const tabs = tabsOf(strip);
  if (tabs.length < 2) {
    return false;
  }
  const active = currentIn(strip);
  const current =
    active instanceof HTMLAnchorElement ? tabs.indexOf(active) : -1;
  tabs[stepIndex(Math.max(current, 0), by, tabs.length)]?.click();
  return true;
};

const activeTabId = (strip: HTMLElement) =>
  currentIn(strip)?.closest<HTMLElement>("[data-tab-id]")?.dataset.tabId ??
  null;

const KEEP_ROUTE = () => undefined;

const closeActive = (strip: HTMLElement) => {
  const button = currentIn(strip)
    ?.closest("li")
    ?.querySelector<HTMLButtonElement>("[data-tab-close]");
  button?.click();
  return button !== undefined && button !== null;
};

export function useDesktopTabKeys() {
  const router = useRouter();
  const reopen = useReopenTab();
  const tabs = useTabActions({ activeId: null, onEmpty: KEEP_ROUTE });

  const run = useEffectEvent((action: TabKeyAction): boolean => {
    if (action.kind === "history") {
      if (action.by === -1) {
        router.history.back();
      } else {
        router.history.forward();
      }
      return true;
    }
    if (action.kind === "space") {
      router.navigate({ to: action.to }).catch(() => undefined);
      return true;
    }
    if (action.kind === "reopen") {
      return reopen();
    }
    const strip = stripOf();
    if (strip === null) {
      return false;
    }
    switch (action.kind) {
      case "new": {
        const button = strip.querySelector<HTMLElement>("[data-tab-new]");
        button?.click();
        return button !== null;
      }
      case "close":
        return closeActive(strip);
      case "closeOthers":
        tabs.closeOthers(activeTabId(strip));
        return true;
      case "select":
        return selectTab(strip, action.index);
      case "step":
        return stepTab(strip, action.by);
      default:
        return false;
    }
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const action = event.defaultPrevented ? null : resolveTabKey(event);
      const allowed =
        action !== null && (desktop !== null || runsOnWeb(action));
      if (allowed && run(action)) {
        event.preventDefault();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);
}
