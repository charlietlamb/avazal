import { iconButtonVariants } from "@avazal/ui/lib/styles/buttons/icon-button-variants";
import { cn } from "@avazal/ui/lib/utils";

export const CONVERSATION_BAR_BUTTON = cn(
  iconButtonVariants({ size: "sm", variant: "toolbar" }),
  "layout-end [&_svg]:size-4"
);
