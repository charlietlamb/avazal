import { type ComponentType, createContext, type ReactNode } from "react";

export interface TriggersHeaderProps {
  readonly actions?: ReactNode;
  readonly name?: string;
  readonly ruled: boolean;
  readonly status?: ReactNode;
}

export const TriggersHeader =
  createContext<ComponentType<TriggersHeaderProps> | null>(null);
