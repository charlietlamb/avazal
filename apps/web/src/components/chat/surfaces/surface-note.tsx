import type { ReactNode } from "react";
import { InfoIcon } from "@/components/chat/chat-icons";

export function SurfaceNote({
  action,
  children,
}: {
  readonly action?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <div className="flex h-8 shrink-0 items-center gap-2 px-1">
      <InfoIcon className="size-3.25 shrink-0 text-ink-subtle" />
      <p className="min-w-0 flex-1 truncate text-ink-faint text-xs">
        {children}
      </p>
      {action}
    </div>
  );
}
