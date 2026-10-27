import type { ReactNode } from "react";
import {
  ComposerContext,
  type ComposerContextValue,
} from "@/components/chat/composer/composer-context";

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
