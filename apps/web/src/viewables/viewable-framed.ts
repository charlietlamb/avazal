import { createContext, use } from "react";

/* True inside a viewable frame, whose header stands in for the body's own. */
export const ViewableFramedContext = createContext(false);

export const useViewableFramed = () => use(ViewableFramedContext);
