import { InlineRef } from "@avazal/ui/components/inline-ref/inline-ref";
import type { InlineProps } from "@/components/chat/rich/inline/inline-props";

const HEX = /^#[0-9a-f]{3,8}$/i;

export function ColorInline({ inline: { value } }: InlineProps<"Color">) {
  return (
    <InlineRef>
      <InlineRef.Icon className="p-[0.1em]">
        <span
          className="rounded-xs ring-1 ring-edge ring-inset"
          style={HEX.test(value) ? { backgroundColor: value } : undefined}
        />
      </InlineRef.Icon>
      <InlineRef.Label className="font-mono font-normal text-[0.875em]">
        {value}
      </InlineRef.Label>
    </InlineRef>
  );
}
