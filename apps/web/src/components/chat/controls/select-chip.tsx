import { XIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";

export function Chip({ children }: { readonly children: ReactNode }) {
  return (
    <span className="flex h-5 items-center gap-1 rounded-item bg-chip px-1.5 font-medium text-ink text-xs">
      {children}
      <XIcon className="size-2.5 text-ink-subtle" />
    </span>
  );
}
