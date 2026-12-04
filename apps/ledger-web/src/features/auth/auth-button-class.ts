import { cn } from "@avazal/ui/lib/utils";
import {
  BUTTON_BASE,
  BUTTON_VARIANT,
  type ButtonVariant,
} from "@/components/controls/button-styles";

export const authButtonClass = (variant: ButtonVariant, className?: string) =>
  cn(
    BUTTON_BASE,
    BUTTON_VARIANT[variant],
    "h-9 w-full justify-center gap-2 rounded-md px-3 text-sm/5",
    className
  );
