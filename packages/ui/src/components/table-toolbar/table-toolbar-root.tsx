import {
  TableToolbarContext,
  type TableToolbarContextValue,
} from "@avazal/ui/lib/table-toolbar/table-toolbar-context";
import type { ReactNode } from "react";

export function TableToolbarRoot({
  actions,
  children,
  meta,
  state,
}: TableToolbarContextValue & { readonly children: ReactNode }) {
  return (
    <TableToolbarContext value={{ actions, meta, state }}>
      {children}
    </TableToolbarContext>
  );
}
