import { createContext } from "react";

export interface RichTextContextValue {
  readonly state: {
    readonly jumbo: boolean;
    readonly links: "pill" | "text";
  };
}

export const RichTextContext = createContext<RichTextContextValue>({
  state: { jumbo: false, links: "pill" },
});
