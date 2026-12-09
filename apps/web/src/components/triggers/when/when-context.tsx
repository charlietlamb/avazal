import type { TriggerScope } from "@avazal/schema/ambient/triggers/trigger";
import { MissingProvider } from "@avazal/ui/lib/missing-provider";
import { createContext, use } from "react";
import type { SourceTag, TriggerSource } from "@/triggers/trigger-model";
import type { WhenOptions } from "@/triggers/use-when-options";
import type { WhenValues } from "@/triggers/when-values";

export interface WhenContextValue {
  readonly actions: {
    readonly fits: (fitsPrompt: boolean) => void;
    readonly put: (source: TriggerSource) => void;
    readonly remove: (tag: SourceTag) => void;
  };
  readonly meta: {
    readonly options: WhenOptions;
    readonly scope: TriggerScope;
  };
  readonly state: { readonly when: WhenValues };
}

export const WhenContext = createContext<WhenContextValue | null>(null);

export const useWhen = () => {
  const value = use(WhenContext);
  if (value === null) {
    throw new MissingProvider({
      provider: "WhenContext",
      message: "useWhen needs a WhenMenu.",
    });
  }
  return value;
};
