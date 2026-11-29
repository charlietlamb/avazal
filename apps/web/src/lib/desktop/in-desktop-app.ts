import { createContext } from "react";
import { desktop } from "@/lib/desktop/desktop";

export const InDesktopApp = createContext(desktop !== null);
