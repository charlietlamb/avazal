import { ListSwapContext } from "@avazal/ui/lib/state/list-context";
import type { ReactNode } from "react";

export function ListSwap({ children }: { readonly children: ReactNode }) {
  return <ListSwapContext value>{children}</ListSwapContext>;
}
