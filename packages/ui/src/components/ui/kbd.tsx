import { cn } from "@avazal/ui/lib/utils";

const KBD_VARIANTS = {
  inline:
    "h-4 min-w-4 rounded px-1 font-medium text-3xs text-current/70 leading-none border border-current/15 bg-current/10",
  tile: "h-[18px] min-w-[18px] rounded px-[5px] text-[11px] leading-3 bg-key text-key-foreground",
  muted:
    "h-[18px] min-w-[18px] rounded px-[5px] text-[11px] leading-3 bg-key text-ink-muted",
  brand:
    "size-4 rounded text-[11px] leading-3 bg-brand-key text-brand-key-foreground",
} as const;

export function Kbd({
  children,
  className,
  variant = "inline",
}: {
  children: React.ReactNode;
  className?: string;
  variant?: keyof typeof KBD_VARIANTS;
}) {
  return (
    <kbd
      className={cn(
        "inline-flex items-center justify-center font-sans",
        KBD_VARIANTS[variant],
        className
      )}
    >
      {children}
    </kbd>
  );
}
