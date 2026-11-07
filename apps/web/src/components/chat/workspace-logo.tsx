import type { Workspace } from "@avazal/schema/chat/chat";
import { cn } from "@avazal/ui/lib/utils";

export function WorkspaceLogo({
  className,
  workspace,
}: {
  readonly className?: string;
  readonly workspace: Workspace;
}) {
  return workspace.iconUrl === null ? (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center rounded-md bg-ink font-semibold text-background",
        className
      )}
    >
      {workspace.name.slice(0, 1).toUpperCase()}
    </span>
  ) : (
    <img
      alt=""
      className={cn("shrink-0 rounded-md object-cover", className)}
      height={28}
      src={workspace.iconUrl}
      width={28}
    />
  );
}
