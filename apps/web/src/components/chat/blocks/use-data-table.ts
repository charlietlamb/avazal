import { useForm, useStore } from "@tanstack/react-form";
import { useState } from "react";
import type { AppDataTable } from "@/chat/app-content/app-content";
import { dataTableView } from "@/chat/app-content/data-table-view";

export function useDataTable(table: AppDataTable) {
  const [view, setView] = useState({ column: -1, descending: false, page: 0 });
  const form = useForm({ defaultValues: { query: "" } });
  const query = useStore(form.store, (state) => state.values.query);
  const result = dataTableView(table, { ...view, query });
  return {
    query,
    interactive: table.rows.length - 1 > table.pageSize,
    result,
    sort: view.column,
    descending: view.descending,
    filter: (next: string) => {
      form.setFieldValue("query", next);
      setView({ ...view, page: 0 });
    },
    sortBy: (column: number) =>
      setView({
        column,
        descending: column === view.column && !view.descending,
        page: 0,
      }),
    goTo: (page: number) => setView({ ...view, page }),
  };
}

export type DataTableState = ReturnType<typeof useDataTable>;
