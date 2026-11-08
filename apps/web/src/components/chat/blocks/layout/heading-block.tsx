import type { BlockProps } from "@/components/chat/blocks/block-props";

export function HeadingBlock({ block }: BlockProps<"heading">) {
  return (
    <p className="font-semibold text-base text-ink leading-5.5">{block.text}</p>
  );
}
