import { Kbd } from "@avazal/ui/components/kbd";
import type { ReactNode } from "react";

export function AgentKey({
  children,
  keys,
}: {
  readonly children: ReactNode;
  readonly keys: string;
}) {
  return (
    <span className="flex shrink-0 items-center gap-1.5 text-ink-subtle text-xs">
      <Kbd>{keys}</Kbd>
      {children}
    </span>
  );
}
