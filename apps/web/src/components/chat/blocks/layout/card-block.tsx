import type { BlockProps } from "@/components/chat/blocks/block-props";
import { ActionsBlock } from "@/components/chat/blocks/layout/actions-block";
import { RichTextView } from "@/components/chat/rich-text";
export function CardBlock({ block, id }: BlockProps<"card">) {
  return (
    <div
      className="flex min-w-0 flex-1 flex-col gap-3 overflow-hidden rounded-lg border border-border-subtle p-3"
      data-rich-card=""
    >
      {block.image ? (
        <img
          alt={block.image.alt}
          className="aspect-video w-full rounded object-cover"
          height={360}
          loading="lazy"
          src={block.image.url}
          width={640}
        />
      ) : null}
      <div className="flex min-w-0 items-start gap-2">
        {block.icon ? (
          <img
            alt={block.icon.alt}
            className="size-6 rounded object-cover"
            height={24}
            src={block.icon.url}
            width={24}
          />
        ) : null}
        <div className="flex min-w-0 flex-col gap-1">
          <RichTextView
            className="font-medium text-sm leading-5"
            content={block.title}
          />
          <RichTextView
            className="text-ink-muted text-xs leading-4"
            content={block.subtitle}
          />
        </div>
      </div>
      <RichTextView
        className="text-ink-body text-sm leading-5"
        content={block.body}
      />
      {block.subtext.blocks.length > 0 ? (
        <RichTextView
          className="text-ink-muted text-xs leading-4"
          content={block.subtext}
        />
      ) : null}
      {block.controls.length > 0 ? (
        <div className="mt-auto flex justify-end">
          <ActionsBlock
            block={{ kind: "actions", controls: block.controls }}
            id={id}
          />
        </div>
      ) : null}
    </div>
  );
}
