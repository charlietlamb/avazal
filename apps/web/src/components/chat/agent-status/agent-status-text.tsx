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
        "fade-in-0 min-w-0 animate-in truncate text-label leading-4.5 duration-150 motion-reduce:animate-none",
        className
      )}
      key={line}
    >
      {line}
    </span>
  );
}
