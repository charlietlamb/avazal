import { Kbd } from "@avazal/ui/components/kbd";
import { cn } from "@avazal/ui/lib/utils";

export function KeyHints({
  className,
  save,
}: {
  readonly className?: string;
  readonly save: string;
}) {
  return (
    <span
      aria-hidden
      className={cn("flex items-center justify-end gap-2.5", className)}
    >
      {[
        ["Enter", save],
        ["Esc", "Cancel"],
      ].map(([key, label]) => (
        <span className="flex items-center gap-1" key={key}>
          <Kbd className="h-4 shadow-none">{key}</Kbd>
          <span className="text-2xs text-ink-subtle leading-3.5">{label}</span>
        </span>
      ))}
    </span>
  );
}
