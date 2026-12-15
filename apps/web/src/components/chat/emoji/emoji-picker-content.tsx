import { PopoverContent } from "@avazal/ui/components/overlays/popover";
import type { ComponentProps } from "react";

export function EmojiPickerContent(
  props: Pick<
    ComponentProps<typeof PopoverContent>,
    "align" | "children" | "finalFocus" | "side"
  >
) {
  return <PopoverContent className="overflow-hidden p-0" {...props} />;
}
