import { createContext, use } from "react";

export type ComposerFrameVariant = "card" | "well";

export const ComposerFrameVariantContext =
  createContext<ComposerFrameVariant>("card");

export const useComposerFrameVariant = () => use(ComposerFrameVariantContext);
