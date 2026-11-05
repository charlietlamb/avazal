import type { ReactNode } from "react";
import type { ComposerContextValue } from "@/chat/composer/composer-engine-types";
import { ComposerContext } from "@/components/chat/composer/composer-context";

export function ComposerProvider({
  actions,
  children,
  meta,
  state,
}: ComposerContextValue & { readonly children: ReactNode }) {
  return (
    <ComposerContext value={{ actions, meta, state }}>
      {children}
    </ComposerContext>
  );
}
