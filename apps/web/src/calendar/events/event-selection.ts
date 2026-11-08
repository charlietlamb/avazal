import { createContext, use } from "react";

export interface EventSelection {
  readonly select: (eventId: string) => void;
  readonly selected: string | null;
  readonly warm: (eventId: string) => void;
}

export const EventSelectionContext = createContext<EventSelection | null>(null);

export const useEventSelection = () => use(EventSelectionContext);
