import { useRouter } from "@tanstack/react-router";
import { useEffect, useEffectEvent } from "react";
import { desktop } from "@/lib/desktop";
import { resolveTabKey, stepIndex, type TabKeyAction } from "@/lib/tab-keys";

const MAX_CLOSED = 20;
const closed: string[] = [];

const stripOf = () => document.querySelector<HTMLElement>("[data-tab-strip]");

const tabsOf = (strip: HTMLElement) => [
  ...strip.querySelectorAll<HTMLAnchorElement>("a[href]"),
];

const hrefOfClosing = (button: Element) =>
  button.closest("li")?.querySelector<HTMLAnchorElement>("a[href]")?.href ??
  null;

const remember = (href: string | null) => {
  if (href === null) {
    return;
  }
  closed.push(href);
  if (closed.length > MAX_CLOSED) {
    closed.shift();
  }
};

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
  const current = tabs.findIndex(
    (tab) => tab.getAttribute("aria-current") === "page"
  );
  tabs[stepIndex(Math.max(current, 0), by, tabs.length)]?.click();
  return true;
};

const closeActive = (strip: HTMLElement) => {
  const button = strip
    .querySelector("[aria-current=page]")
    ?.closest("li")
    ?.querySelector<HTMLButtonElement>("[data-tab-close]");
  button?.click();
  return button !== undefined && button !== null;
};

export function useDesktopTabKeys() {
  const router = useRouter();

  const run = useEffectEvent((action: TabKeyAction): boolean => {
    if (action.kind === "history") {
      if (action.by === -1) {
        router.history.back();
      } else {
        router.history.forward();
      }
      return true;
    }
    if (action.kind === "reopen") {
      const href = closed.pop();
      if (href === undefined) {
        return false;
      }
      const url = new URL(href);
      router
        .navigate({ href: url.pathname + url.search })
        .catch(() => undefined);
      return true;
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
      case "select":
        return selectTab(strip, action.index);
      case "step":
        return stepTab(strip, action.by);
      default:
        return false;
    }
  });

  useEffect(() => {
    if (desktop === null) {
      return;
    }
    const onClick = (event: MouseEvent) => {
      const button =
        event.target instanceof Element
          ? event.target.closest("[data-tab-close]")
          : null;
      if (button !== null) {
        remember(hrefOfClosing(button));
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      const action = event.defaultPrevented ? null : resolveTabKey(event);
      if (action !== null && run(action)) {
        event.preventDefault();
      }
    };
    document.addEventListener("click", onClick, true);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);
}
