import { createContext, use } from "react";

type AddFiles = (files: readonly File[]) => void;

export const TaskFilesContext = createContext<AddFiles | null>(null);

export const useAddTaskFiles = () => use(TaskFilesContext);
