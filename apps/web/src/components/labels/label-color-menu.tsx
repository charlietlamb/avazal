import type { LabelColor } from "@avazal/schema/mail-ai";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/popover";
import { useState } from "react";
import { LabelColorPicker } from "@/components/labels/label-color-picker";
import { FLOATING_MENU } from "@/components/mail/floating-menu";
import { LabelDot } from "@/components/mail/label-dot";
import { LABEL_COLORS } from "@/mail/label-colors";

export function LabelColorMenu({
  onChange,
  value,
}: {
  readonly onChange: (color: LabelColor) => void;
  readonly value: LabelColor;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger
        aria-label={`Color: ${LABEL_COLORS[value].name}`}
        className="-m-1 flex h-7 w-5 shrink-0 cursor-pointer items-center justify-center rounded-sm outline-none hover:bg-alpha-4 focus-visible:ring-2 focus-visible:ring-ring aria-expanded:bg-alpha-4"
        type="button"
      >
        <LabelDot className="rounded-2xs" color={value} />
      </PopoverTrigger>
      <PopoverContent align="start" className={FLOATING_MENU}>
        <LabelColorPicker
          onChange={(color) => {
            onChange(color);
            setOpen(false);
          }}
          value={value}
        />
      </PopoverContent>
    </Popover>
  );
}
