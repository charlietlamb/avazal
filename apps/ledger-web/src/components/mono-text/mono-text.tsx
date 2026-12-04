import type { ReactNode } from "react";

export function MonoText({ children }: { readonly children: ReactNode }) {
  return <div className="font-mono text-ink text-xs/4">{children}</div>;
}
