import type { BlockProps } from "@/components/chat/blocks/block-props";
import { BLOCK_TEXT } from "@/components/chat/blocks/block-text";
import { RichTextView } from "@/components/chat/rich-text";

export function AppRichBlock({ block }: BlockProps<"rich">) {
  return <RichTextView className={BLOCK_TEXT} content={block.text} />;
}
