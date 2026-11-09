import { useEffect, useLayoutEffect, useRef } from "react";
import type {
  CommandMenuApp,
  CommandMenuPage,
} from "@/command-menu/command-menu-types";
import { createStore, useStore } from "@/lib/storage/external-store";

interface CommandMenuState {
  readonly app: CommandMenuApp;
  readonly inlineMenus: number;
  readonly open: boolean;
  readonly page: CommandMenuPage | null;
  readonly pageQuery: string;
  readonly query: string;
}

const CLOSED = {
  app: "all",
  open: false,
  page: null,
  pageQuery: "",
  query: "",
} as const;

const menu = createStore<CommandMenuState>({ ...CLOSED, inlineMenus: 0 });
let inlineToggle: (() => void) | null = null;

const update = (patch: Partial<CommandMenuState>) => {
  const current = menu.get();
  const changed = Object.entries(patch).some(
    ([key, value]) => current[key as keyof CommandMenuState] !== value
  );
  if (changed) {
    menu.set({ ...current, ...patch });
  }
};

export const closeCommandMenu = () => update(CLOSED);

export const toggleCommandMenu = () => {
  const { open } = menu.get();
  if (!open && inlineToggle !== null) {
    inlineToggle();
    return;
  }
  update(open ? CLOSED : { ...CLOSED, open: true });
};

export const setCommandMenuQuery = (query: string) => update({ query });

export const setCommandMenuApp = (app: CommandMenuApp) => update({ app });

export const openCommandMenuPage = (page: CommandMenuPage) =>
  update({ open: true, page, pageQuery: "" });

export const closeCommandMenuPage = () => update({ page: null, pageQuery: "" });

export const setCommandMenuPageQuery = (pageQuery: string) =>
  update({ pageQuery });

export const useCommandMenuOpen = () => useStore(menu, (state) => state.open);

export const useCommandMenuQuery = () => useStore(menu, (state) => state.query);

export const useCommandMenuApp = () => useStore(menu, (state) => state.app);

export const useCommandMenuPage = () => useStore(menu, (state) => state.page);

export const useCommandMenuPageQuery = () =>
  useStore(menu, (state) => state.pageQuery);

export const useCommandMenuWanted = () =>
  useStore(menu, (state) => state.open || state.inlineMenus > 0);

export const useInlineCommandMenu = ({
  open,
  toggle,
}: {
  readonly open: boolean;
  readonly toggle: () => void;
}) => {
  const latest = useRef(toggle);
  useLayoutEffect(() => {
    latest.current = toggle;
  });
  useEffect(() => {
    const route = () => latest.current();
    inlineToggle = route;
    return () => {
      if (inlineToggle === route) {
        inlineToggle = null;
      }
    };
  }, []);
  useEffect(() => {
    if (!open) {
      return;
    }
    update({ inlineMenus: menu.get().inlineMenus + 1 });
    return () => update({ inlineMenus: menu.get().inlineMenus - 1 });
  }, [open]);
};
