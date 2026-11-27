import { createContext, use } from "react";

interface AddTaskFiles {
  readonly add: (files: readonly File[]) => void;
  readonly intoText: boolean;
}

export const TaskFilesContext = createContext<AddTaskFiles | null>(null);

export const useAddTaskFiles = () => use(TaskFilesContext);
