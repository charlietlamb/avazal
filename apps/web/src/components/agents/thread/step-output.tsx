import { cn } from "@avazal/ui/lib/utils";

export function StepOutput({
  className,
  text,
}: {
  readonly className?: string;
  readonly text: string;
}) {
  return (
    <div
      className={cn(
        "flex max-h-28 flex-col-reverse overflow-y-auto",
        className
      )}
    >
      <pre className="whitespace-pre-wrap break-all px-3 py-2 font-mono text-2xs text-ink-muted leading-4">
        {text}
      </pre>
    </div>
  );
}
