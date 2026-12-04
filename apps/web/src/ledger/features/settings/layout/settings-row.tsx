import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps, ReactNode } from "react";

export function SettingsRow({
  label,
  className,
  children,
  ...props
}: Omit<ComponentProps<"div">, "children"> & {
  readonly children?: ReactNode;
  readonly label: string;
}) {
  return (
    <div
      className={cn("flex h-12 shrink-0 items-center gap-3", className)}
      {...props}
    >
      <span className="grow basis-0 font-medium text-ink text-label/4.5">
        {label}
      </span>
      {children}
    </div>
  );
}
