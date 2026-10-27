import { createContext } from "react";

export interface RichTextContextValue {
  readonly state: { readonly jumbo: boolean };
}

export const RichTextContext = createContext<RichTextContextValue>({
  state: { jumbo: false },
});
