import { useKeymap } from "@avazal/ui/hooks/keyboard/use-keymap";
import { useRouter } from "@tanstack/react-router";
import { useCommandKeys } from "@/keyboard/use-command-keys";
import { desktop } from "@/lib/desktop/desktop";
import {
  runsOnWeb,
  stepIndex,
  TAB_COMMANDS,
  type TabKeyAction,
  tabSelectOf,
} from "@/lib/input/tab-keys";
import { MAIN_PANE } from "@/panes/pane-layout";
import { closePane, focusedPane, focusedRouter } from "@/panes/pane-store";
import { useReopenTab } from "@/tabs/navigation/use-reopen-tab";
import { useTabActions } from "@/tabs/navigation/use-tab-actions";

const stripOf = () => document.querySelector<HTMLElement>("[data-tab-strip]");

const currentIn = (strip: HTMLElement) =>
  [...strip.querySelectorAll("[aria-current=page]")].at(-1) ?? null;

const tabsOf = (strip: HTMLElement) => [
  ...strip.querySelectorAll<HTMLElement>("[data-tab-id] [data-tab-link]"),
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
  const current = active instanceof HTMLElement ? tabs.indexOf(active) : -1;
  tabs[stepIndex(Math.max(current, 0), by, tabs.length)]?.click();
  return true;
};

const activeTabId = (strip: HTMLElement) =>
  currentIn(strip)?.closest<HTMLElement>("[data-tab-id]")?.dataset.tabId ??
  null;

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
  const tabs = useTabActions({ activeId: null });

  const run = (action: TabKeyAction): boolean => {
    if (action.kind === "history") {
      const { history } = focusedRouter() ?? router;
      if (action.by === -1) {
        history.back();
      } else {
        history.forward();
      }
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
        /* ⌘W in a focused split pane closes the pane, not its tab. */
        if (focusedPane() !== MAIN_PANE && closePane(focusedPane())) {
          return true;
        }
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
  };

  const allowed = (action: TabKeyAction) =>
    (desktop !== null || runsOnWeb(action)) && run(action);
  const ignore = (event: KeyboardEvent) => event.defaultPrevented;

  useCommandKeys(
    Object.fromEntries(
      Object.entries(TAB_COMMANDS).map(([id, action]) => [
        id,
        () => allowed(action),
      ])
    ),
    { capture: true, ignore }
  );
  useKeymap(
    (event) => {
      const action = tabSelectOf(event);
      return action !== null && allowed(action);
    },
    { capture: true, ignore }
  );
}
