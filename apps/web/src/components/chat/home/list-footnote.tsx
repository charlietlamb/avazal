import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { InfoIcon } from "@/components/chat/chat-icons";

export function ListFootnote({
  children,
  className,
  trailing,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly trailing?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex h-11 shrink-0 items-center gap-2 px-3 pt-2",
        className
      )}
    >
      <InfoIcon className="size-4 shrink-0 text-ink-subtle" />
      <p className="min-w-0 flex-1 text-ink-faint text-xs leading-4">
        {children}
      </p>
      {trailing}
    </div>
  );
}
