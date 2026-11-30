import { List } from "@avazal/ui/components/list/list";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

const LANES = {
  control: "ml-auto shrink",
  action: "min-h-6 sm:min-w-26 sm:justify-end",
  status: "min-h-6 sm:w-32 sm:justify-end",
  connection: "min-h-6 gap-2.5 sm:w-55 sm:justify-end",
} as const;

export function SettingsLane({
  className,
  kind,
  ...props
}: ComponentProps<typeof List.Lane> & { readonly kind: keyof typeof LANES }) {
  return <List.Lane className={cn(LANES[kind], className)} {...props} />;
}
