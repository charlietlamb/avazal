import type { ReactNode } from "react";

export interface Glyph {
  readonly body: ReactNode;
  readonly viewBox?: string;
}
