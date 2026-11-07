import { SOFT_FILL } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { BLOCK_CONTROL } from "@/components/chat/blocks/block-button";

export const CONTROL_FACE = cn(
  BLOCK_CONTROL,
  SOFT_FILL,
  "h-7 gap-1.5 rounded-control px-2.5 font-normal text-ink-menu text-label leading-4 data-popup-open:bg-alpha-8"
);

export const VALUE = "min-w-0 flex-1 truncate text-left";
