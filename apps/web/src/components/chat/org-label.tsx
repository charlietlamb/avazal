import type { ChatOrg } from "@avazal/schema/chat";
import { cn } from "@avazal/ui/lib/utils";

export function OrgLabel({
  className,
  org,
}: {
  readonly className?: string;
  readonly org: ChatOrg;
}) {
  return (
    <span
      className={cn(
        "flex h-4 shrink-0 items-center rounded-sm px-1 font-normal text-2xs text-ink-muted leading-3.5 shadow-line",
        className
      )}
    >
      {org.name}
    </span>
  );
}
