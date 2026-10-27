import { cn } from "@avazal/ui/lib/utils";

export function DotSeparator({ className }: { readonly className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("size-0.75 shrink-0 rounded-2xs bg-ink-subtle", className)}
    />
  );
}
