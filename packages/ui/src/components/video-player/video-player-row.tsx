import type { ReactNode } from "react";

export function VideoPlayerRow({ children }: { readonly children: ReactNode }) {
  return <div className="flex h-7 items-center gap-0.5">{children}</div>;
}
