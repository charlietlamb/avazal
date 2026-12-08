import { MissingProvider } from "@avazal/ui/lib/missing-provider";
import { createContext, use } from "react";
import type { ShareDialogValue } from "@/access/use-share-dialog";

export const ShareContext = createContext<ShareDialogValue | null>(null);

export const useShare = () => {
  const value = use(ShareContext);
  if (value === null) {
    throw new MissingProvider({
      provider: "ShareContext",
      message: "useShare must be used inside ShareContext",
    });
  }
  return value;
};
