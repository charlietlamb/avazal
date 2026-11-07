import { Pill } from "@avazal/ui/components/pill/pill";
import type { InlineProps } from "@/components/chat/rich/inline/inline-props";

const HEX = /^#[0-9a-f]{3,8}$/i;

export function ColorInline({ inline: { value } }: InlineProps<"Color">) {
  return (
    <Pill className="pl-1.25" variant="inline">
      <span
        className="size-2.5 shrink-0 rounded-xs ring-1 ring-edge ring-inset"
        style={HEX.test(value) ? { backgroundColor: value } : undefined}
      />
      <span className="font-mono font-normal text-xs leading-4.5">{value}</span>
    </Pill>
  );
}
