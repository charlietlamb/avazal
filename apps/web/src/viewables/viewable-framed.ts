import { createContext, type ReactNode, use } from "react";

/* Set inside a viewable frame, whose header stands in for the body's own. */
export const ViewableFramedContext = createContext<{
  readonly opener: ReactNode;
} | null>(null);

export const useViewableFramed = () => use(ViewableFramedContext) !== null;

export const useViewableOpener = () =>
  use(ViewableFramedContext)?.opener ?? null;
