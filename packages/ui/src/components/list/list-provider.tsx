import {
  ListContext,
  type ListController,
} from "@avazal/ui/lib/state/list-context";
import { type ReactNode, use, useMemo } from "react";

export function ListProvider({
  actions,
  children,
  meta,
  state,
}: ListController & { readonly children: ReactNode }) {
  const { state: outer } = use(ListContext);
  const value = useMemo(
    () => ({ actions, meta, state: { ...state, density: outer.density } }),
    [actions, meta, state, outer.density]
  );
  return <ListContext value={value}>{children}</ListContext>;
}
