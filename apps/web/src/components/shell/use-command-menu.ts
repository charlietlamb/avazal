import { type KeyboardEvent, useState } from "react";
import type {
  CommandMenuApp,
  CommandMenuContents,
  CommandMenuItem,
} from "@/command-menu/command-menu-types";
import { commandMenuView } from "@/command-menu/command-menu-view";
import { stepCommandMenuApp } from "@/components/shell/command-menu-tabs";
import { isModKey } from "@/lib/modifier-keys";
import { openInNewTab } from "@/tabs/tab-store";

const APP_STEP: Readonly<Record<string, 1 | -1>> = {
  ArrowLeft: -1,
  ArrowRight: 1,
};

const isMenuToggle = (event: KeyboardEvent<HTMLDivElement>) =>
  event.key.toLowerCase() === "k" &&
  isModKey(event) &&
  !(event.shiftKey || event.altKey);

const appStep = (event: KeyboardEvent<HTMLDivElement>, query: string) => {
  if (event.key === "Tab") {
    return event.shiftKey ? -1 : 1;
  }
  return query === "" ? APP_STEP[event.key] : undefined;
};

export function useCommandMenu({
  app,
  contents,
  onAppChange,
  onClose,
  query,
}: {
  readonly app: CommandMenuApp;
  readonly contents: CommandMenuContents;
  readonly onAppChange: (app: CommandMenuApp) => void;
  readonly onClose: () => void;
  readonly query: string;
}) {
  const { sections, searchText } = commandMenuView(contents, query, app);
  const [selected, setSelected] = useState("");
  const switchApp = (next: CommandMenuApp) => {
    setSelected("");
    onAppChange(next);
  };
  const run = (item: CommandMenuItem) => {
    onClose();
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
      switchApp(stepCommandMenuApp(app, step));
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
    onKeyDown,
    results: { app, query, run, runSearch, searchText, sections },
    selected,
    setSelected,
    switchApp,
  };
}
