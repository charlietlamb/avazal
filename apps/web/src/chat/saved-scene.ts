import { createContext, use } from "react";

export interface SavedScene {
  readonly reminderMenu: boolean;
}

export const SavedSceneContext = createContext<SavedScene>({
  reminderMenu: false,
});

export const useSavedScene = () => use(SavedSceneContext);
