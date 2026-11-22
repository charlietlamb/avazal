import { createContext, use } from "react";
import type { DemoControls } from "./use-demo-controls";

export const DemoContext = createContext<DemoControls | null>(null);

export const useDemo = () => {
  const controls = use(DemoContext);
  if (controls === null) {
    throw new Error("useDemo needs a DemoPanel");
  }
  return controls;
};
