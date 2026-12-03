import type {
  SourceTag,
  TriggerScope,
  TriggerSource,
} from "@avazal/schema/ambient/triggers/trigger";
import { createContext, use } from "react";
import type { WhenOptions } from "@/triggers/use-when-options";
import type { WhenValues } from "@/triggers/when-values";

export interface WhenContextValue {
  readonly state: { readonly when: WhenValues };
  readonly actions: {
    readonly fits: (fitsPrompt: boolean) => void;
    readonly put: (source: TriggerSource) => void;
    readonly remove: (tag: SourceTag) => void;
  };
  readonly meta: {
    readonly options: WhenOptions;
    readonly scope: TriggerScope;
    readonly zone: string | null;
  };
}

export const WhenContext = createContext<WhenContextValue | null>(null);

export const useWhen = () => {
  const value = use(WhenContext);
  if (value === null) {
    throw new Error("useWhen needs a WhenMenu.");
  }
  return value;
};
