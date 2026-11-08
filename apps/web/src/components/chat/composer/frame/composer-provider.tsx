import type { ReactNode } from "react";
import type { ComposerContextValue } from "@/chat/composer/editor/composer-engine-types";
import { ComposerContext } from "@/components/chat/composer/frame/composer-context";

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
