import type { ReactNode } from "react";
import { ActionScopeProvider } from "@/components/chat/blocks/block-actions";

export function BlocksColumn({ children }: { readonly children: ReactNode }) {
  return (
    <div className="flex w-160 max-w-full flex-col gap-2.5">
      <ActionScopeProvider>{children}</ActionScopeProvider>
    </div>
  );
}
