import type { ReactNode } from "react";
import { InfoIcon } from "@/components/chat/chat-icons";

export function ListNote({
  children,
  trailing,
}: {
  readonly children: ReactNode;
  readonly trailing?: ReactNode;
}) {
  return (
    <div className="flex h-10 shrink-0 items-center gap-2 px-4.5">
      <InfoIcon className="size-3.25 shrink-0 text-ink-subtle" />
      <p className="flex-1 text-ink-faint text-xs">{children}</p>
      {trailing}
    </div>
  );
}
