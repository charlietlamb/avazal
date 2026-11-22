import { type KeyboardEvent, useRef, useState } from "react";
import type {
  CommandMenuApp,
  CommandMenuContents,
  CommandMenuItem,
} from "@/command-menu/command-menu-types";
import { commandMenuView } from "@/command-menu/command-menu-view";
import { SEARCH_ROW_VALUE } from "@/components/shell/command-menu/command-menu-search-row";
import {
  commandMenuApps,
  stepCommandMenuApp,
} from "@/components/shell/command-menu/command-menu-tabs";
import { isModKey } from "@/lib/input/modifier-keys";
import { openInNewTab } from "@/tabs/store/tab-store";
import { useWorkspaceFeatures } from "@/workspace-features/use-workspace-features";

const APP_STEP: Readonly<Record<string, 1 | -1>> = {
  ArrowLeft: -1,
  ArrowRight: 1,
};

export const isMenuToggle = (event: KeyboardEvent<HTMLDivElement>) =>
  event.key.toLowerCase() === "k" &&
  isModKey(event) &&
  !(event.shiftKey || event.altKey);

const appStep = (event: KeyboardEvent<HTMLDivElement>, query: string) => {
  if (event.key === "Tab") {
    return event.shiftKey ? -1 : 1;
  }
  return query === "" ? APP_STEP[event.key] : undefined;
};

interface CommandMenuChoice {
  readonly app: CommandMenuApp;
  readonly key: string;
  readonly query: string;
}

export function useCommandMenu({
  app,
  contents,
  onAppChange,
  onClose,
  onQueryChange,
  query,
}: {
  readonly app: CommandMenuApp;
  readonly contents: CommandMenuContents;
  readonly onAppChange: (app: CommandMenuApp) => void;
  readonly onClose: () => void;
  readonly onQueryChange: (query: string) => void;
  readonly query: string;
}) {
  const { sections, searchText } = commandMenuView(contents, query, app);
  const apps = commandMenuApps(useWorkspaceFeatures());
  const [choice, setChoice] = useState<CommandMenuChoice | null>(null);
  const first =
    sections[0]?.items[0]?.key ?? (searchText === null ? "" : SEARCH_ROW_VALUE);
  const chosen = choice?.query === query && choice.app === app;
  const selected = chosen ? choice.key : first;
  const setSelected = (key: string) =>
    setChoice(key === first ? null : { app, key, query });
  const listRef = useRef<HTMLDivElement>(null);
  const changeQuery = (next: string) => {
    listRef.current?.scrollTo({ top: 0 });
    onQueryChange(next);
  };
  const run = (item: CommandMenuItem) => {
    if (item.keepOpen !== true) {
      onClose();
    }
    item.onSelect();
  };
  const runInNewTab = () => {
    const item = sections
      .flatMap((section) => section.items)
      .find((candidate) => candidate.key === selected);
    if (item === undefined) {
      return false;
    }
    if (item.tab === undefined) {
      run(item);
      return true;
    }
    onClose();
    openInNewTab(item.tab);
    return true;
  };
  const runSearch = () => {
    if (searchText === null || contents.search === null) {
      return;
    }
    onClose();
    contents.search(searchText);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (isMenuToggle(event)) {
      event.preventDefault();
      onClose();
      return;
    }
    const step = appStep(event, query);
    if (step !== undefined) {
      event.preventDefault();
      onAppChange(stepCommandMenuApp(apps, app, step));
      return;
    }
    if (event.key === "Enter" && event.shiftKey && searchText !== null) {
      event.preventDefault();
      runSearch();
      return;
    }
    if (event.key === "Enter" && isModKey(event) && runInNewTab()) {
      event.preventDefault();
    }
  };
  return {
    changeQuery,
    onKeyDown,
    results: { app, listRef, query, run, runSearch, searchText, sections },
    selected,
    setSelected,
    switchApp: onAppChange,
  };
}
