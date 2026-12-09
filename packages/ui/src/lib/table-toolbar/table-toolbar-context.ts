import type { Filter } from "@avazal/search/filters/filter";
import { MissingProvider } from "@avazal/ui/lib/missing-provider";
import type {
  FilterDates,
  FilterField,
} from "@avazal/ui/lib/table-toolbar/filter-field";
import { createContext, use } from "react";

interface TableToolbarState {
  readonly filters: readonly Filter[];
  readonly search: string;
}

interface TableToolbarActions {
  readonly setFilters: (filters: readonly Filter[]) => void;
  readonly setSearch: (search: string) => void;
}

interface TableToolbarMeta {
  readonly dates: FilterDates;
  readonly design?: string;
  readonly fields: readonly FilterField[];
}

export interface TableToolbarContextValue {
  readonly actions: TableToolbarActions;
  readonly meta: TableToolbarMeta;
  readonly state: TableToolbarState;
}

export const TableToolbarContext =
  createContext<TableToolbarContextValue | null>(null);

export const useTableToolbar = () => {
  const value = use(TableToolbarContext);
  if (value === null) {
    throw new MissingProvider({
      provider: "TableToolbar.Root",
      message: "useTableToolbar needs a TableToolbar.Root",
    });
  }
  return value;
};

export const useDesign = (part: string) => {
  const { design } = useTableToolbar().meta;
  return design === undefined ? undefined : `${design}-${part}`;
};
