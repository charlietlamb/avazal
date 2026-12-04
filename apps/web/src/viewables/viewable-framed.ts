import { createContext, type ReactNode, use } from "react";

export const ViewableFramedContext = createContext<{
  readonly opener: ReactNode;
} | null>(null);

export const useViewableFramed = () => use(ViewableFramedContext) !== null;

export const useViewableOpener = () =>
  use(ViewableFramedContext)?.opener ?? null;
