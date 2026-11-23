import { createContext, type RefObject } from "react";

export const TableScopeContext =
  createContext<RefObject<HTMLTableElement | null> | null>(null);
