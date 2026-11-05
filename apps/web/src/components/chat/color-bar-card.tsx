import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { ATTACHMENT_CARD } from "@/components/chat/attachment-source";
import { LegacyStatusDot } from "@/components/chat/legacy-status-dot";

export function ColorBarCard({
  children,
  color,
}: {
  readonly children: ReactNode;
  readonly color: string | null;
}) {
  return (
    <div className={cn(ATTACHMENT_CARD, "flex-row items-start gap-2")}>
      {color === null ? null : (
        <LegacyStatusDot className="mt-2" color={color} />
      )}
      <div className="flex min-w-0 flex-1 gap-3">{children}</div>
    </div>
  );
}
