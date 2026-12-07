import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import { SettingsItem } from "@/ledger/features/settings/layout/settings-item";

export function SettingsEmpty({ className, ...props }: ComponentProps<"div">) {
  return (
    <SettingsItem
      className={cn("text-ink-secondary text-label/4.5", className)}
      {...props}
    />
  );
}
