import { cn } from "@avazal/ui/lib/utils";
import type { BlockProps } from "@/components/chat/blocks/block-props";
import { BLOCK_TEXT } from "@/components/chat/blocks/block-text";
import { ControlView } from "@/components/chat/controls/control-view";
import { RichTextView } from "@/components/chat/rich-text";

export function TextBlock({ block, id }: BlockProps<"text">) {
  if (block.accessory === null) {
    return <RichTextView className={BLOCK_TEXT} content={block.text} />;
  }
  return (
    <div className="flex items-start gap-4">
      <RichTextView
        className={cn("min-w-0 flex-1", BLOCK_TEXT)}
        content={block.text}
      />
      <ControlView control={block.accessory} id={id} />
    </div>
  );
}
