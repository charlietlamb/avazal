import { ENTER_MOTION } from "@avazal/ui/lib/motion";
import { cn } from "@avazal/ui/lib/utils";
import { useRotatingLine } from "@/components/chat/agent-status/use-rotating-line";

export function AgentStatusText({
  className,
  lines,
}: {
  readonly className?: string;
  readonly lines: readonly string[];
}) {
  const line = useRotatingLine(lines);
  return (
    <span
      className={cn(
        "min-w-0 truncate text-label leading-4.5",
        ENTER_MOTION,
        className
      )}
      key={line}
    >
      {line}
    </span>
  );
}
