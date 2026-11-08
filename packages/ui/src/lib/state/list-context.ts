import { NEVER_CHANGES } from "@avazal/ui/lib/state/external-store";
import type { ListDensity } from "@avazal/ui/lib/styles/navigation/list-styles";
import { createContext, type Ref } from "react";

interface CursorStore {
  readonly get: () => string | null;
  readonly subscribe: (listener: () => void) => () => void;
}

const STATIC_CURSOR: CursorStore = {
  get: () => null,
  subscribe: NEVER_CHANGES,
};

interface ListState {
  readonly cursor: CursorStore;
  readonly density: ListDensity;
}

interface ListActions {
  readonly activate: (id: string) => void;
  readonly setCursor: (id: string | null) => void;
}

interface ListMeta {
  readonly listRef?: Ref<HTMLUListElement>;
}

export interface ListContextValue {
  readonly actions: ListActions;
  readonly meta: ListMeta;
  readonly state: ListState;
}

export type ListController = Omit<ListContextValue, "state"> & {
  readonly state: Omit<ListState, "density">;
};

const ignore = () => undefined;

export const ListContext = createContext<ListContextValue>({
  actions: { activate: ignore, setCursor: ignore },
  meta: {},
  state: { cursor: STATIC_CURSOR, density: "row" },
});

export const ListSwapContext = createContext(false);
