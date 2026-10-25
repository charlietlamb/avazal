import type { ChatFile } from "@avazal/schema/chat-message";
import { cn } from "@avazal/ui/lib/utils";
import { fileBadge } from "@/chat/file-kinds";

export function FileTile({
  className,
  file,
}: {
  readonly className?: string;
  readonly file: ChatFile;
}) {
  return (
    <span
      className={cn(
        "flex size-7 shrink-0 items-center justify-center rounded-md bg-chip font-semibold text-4xs text-ink-muted leading-2.5 tracking-wide",
        className
      )}
    >
      {fileBadge(file)}
    </span>
  );
}
