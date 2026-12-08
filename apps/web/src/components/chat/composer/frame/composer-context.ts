import { MissingProvider } from "@avazal/ui/lib/missing-provider";
import { createContext, use } from "react";
import type { ComposerContextValue } from "@/chat/composer/editor/composer-engine-types";

export const ComposerContext = createContext<ComposerContextValue | null>(null);

export const useComposer = (): ComposerContextValue => {
  const value = use(ComposerContext);
  if (value === null) {
    throw new MissingProvider({
      provider: "ComposerContext",
      message: "Composer parts need a composer provider",
    });
  }
  return value;
};
