import { cn } from "@avazal/ui/lib/utils";
import type { AppBlock } from "@/chat/app-content/app-content";
import { BlockButton } from "@/components/chat/block-button";
import { ChartIcon, DotsIcon } from "@/components/chat/chat-icons";
import { LinkOutLabel } from "@/components/chat/link-out-label";
import { RichTextView } from "@/components/chat/rich-text";

function Block({ block }: { readonly block: AppBlock }) {
  switch (block.kind) {
    case "heading":
      return <p className="font-semibold text-ink text-label">{block.text}</p>;
    case "text":
    case "rich":
      return <RichTextView content={block.text} />;
    case "fields":
      return (
        <div className="flex flex-wrap items-baseline gap-x-7 gap-y-1">
          {block.fields.map((field, index) => (
            <div className="flex items-baseline gap-1.5" key={`field:${index}`}>
              {field.label === null ? null : (
                <span className="font-semibold text-ink-muted text-xs leading-5">
                  {field.label}
                </span>
              )}
              <RichTextView className="text-ink" content={field.value} />
            </div>
          ))}
        </div>
      );
    case "context":
      return (
        <RichTextView
          className="text-ink-subtle text-xs"
          content={block.text}
        />
      );
    case "actions":
      return (
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          {block.buttons.map((button, index) => (
            <BlockButton button={button} key={`button:${index}`} />
          ))}
          {block.hidden > 0 ? (
            <BlockButton
              button={{
                action: null,
                label: `+${block.hidden} more`,
                tone: "default",
                url: null,
              }}
            />
          ) : null}
          {block.overflow ? (
            <span className="flex size-6.5 items-center justify-center rounded-sm text-icon shadow-line">
              <DotsIcon />
            </span>
          ) : null}
        </div>
      );
    case "divider":
      return <hr className="border-border-subtle" />;
    case "image":
      return (
        <img
          alt={block.alt}
          className="max-h-75 max-w-90 rounded-md object-cover"
          height={300}
          src={block.url}
          width={360}
        />
      );
    default:
      return (
        <div className="flex h-9 items-center gap-2 rounded-md px-2.5 ring-1 ring-border ring-inset">
          <ChartIcon className="text-ink-subtle" />
          <span className="flex-1 text-ink-muted text-xs">
            {block.label} Avazal can't show yet
          </span>
          <LinkOutLabel className="text-2xs" />
        </div>
      );
  }
}

export function AppBlocks({
  blocks,
  className,
}: {
  readonly blocks: readonly AppBlock[];
  readonly className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      {blocks.map((block, index) => (
        <Block block={block} key={`${block.kind}:${index}`} />
      ))}
    </div>
  );
}
