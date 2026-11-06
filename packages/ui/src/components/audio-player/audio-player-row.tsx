import type { ReactNode } from "react";

export function AudioPlayerRow({ children }: { readonly children: ReactNode }) {
  return <div className="flex h-6 items-center gap-1 pl-1">{children}</div>;
}
