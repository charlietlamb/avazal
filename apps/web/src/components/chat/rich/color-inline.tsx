import { cn } from "@avazal/ui/lib/utils";
import type { InlineProps } from "@/components/chat/rich/inline-props";
import { PILL } from "@/components/chat/rich/pill-styles";

const HEX = /^#[0-9a-f]{3,8}$/i;

export function ColorInline({ inline: { value } }: InlineProps<"Color">) {
  return (
    <span className={cn(PILL, "pl-1.25")}>
      <span
        className="size-2.5 shrink-0 rounded-xs ring-1 ring-edge ring-inset"
        style={HEX.test(value) ? { backgroundColor: value } : undefined}
      />
      <span className="font-mono font-normal text-xs leading-4.5">{value}</span>
    </span>
  );
}
