import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";

export function DetailRow({
  label,
  className,
  labelClassName,
  children,
}: {
  readonly label: string;
  readonly className?: string;
  readonly labelClassName?: string;
  readonly children: ReactNode;
}) {
  return (
    <div className={cn("flex min-w-0 shrink-0 items-center", className)}>
      <TruncatedText
        className={cn(
          "shrink-0 pr-2 text-ink-faint text-label/4.5",
          labelClassName
        )}
      >
        {label}
      </TruncatedText>
      {children}
    </div>
  );
}
