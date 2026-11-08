import { LIST_HEADING } from "@avazal/ui/lib/styles/navigation/list-styles";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function ListHeading({ className, ...props }: ComponentProps<"li">) {
  return <li className={cn(LIST_HEADING, className)} {...props} />;
}
