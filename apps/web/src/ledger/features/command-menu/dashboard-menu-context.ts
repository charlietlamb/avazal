import { createContext } from "react";

export const DashboardMenuContext = createContext<(open: boolean) => void>(
  () => undefined
);
