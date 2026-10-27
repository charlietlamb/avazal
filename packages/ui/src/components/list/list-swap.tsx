import { ListSwapContext } from "@avazal/ui/lib/list-context";
import type { ReactNode } from "react";

export function ListSwap({ children }: { readonly children: ReactNode }) {
  return <ListSwapContext value>{children}</ListSwapContext>;
}
