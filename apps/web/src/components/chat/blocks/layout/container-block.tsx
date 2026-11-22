import {
  Disclosure,
  DisclosurePanel,
  DisclosureTrigger,
} from "@avazal/ui/components/disclosure";
import { cn } from "@avazal/ui/lib/utils";
import { CaretDownIcon } from "@phosphor-icons/react";
import type { BlockProps } from "@/components/chat/blocks/block-props";
import { BlockView } from "@/components/chat/blocks/block-view";
import { RichTextView } from "@/components/chat/rich-text";

const WIDTH = {
  narrow: "max-w-96",
  standard: "max-w-160",
  wide: "max-w-200",
  full: "w-full",
};
export function ContainerBlock({ block, id }: BlockProps<"container">) {
  const header = (
    <div className="flex min-w-0 flex-1 items-start gap-2">
      {block.icon ? (
        <img
          alt={block.icon.alt}
          className="size-6 rounded-sm object-cover"
          height={24}
          src={block.icon.url}
          width={24}
        />
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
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
  );
  const body = (
    <div className="flex min-w-0 flex-col gap-3 pt-3">
      {block.blocks.map((child, index) => (
        <BlockView block={child} id={`${id}:${index}`} key={child.sourceId} />
      ))}
    </div>
  );
  if (!block.collapsible) {
    return (
      <div className={cn("min-w-0", WIDTH[block.width])}>
        <div
          className={cn(block.divider && "border-border-subtle border-b pb-3")}
        >
          {header}
        </div>
        {body}
      </div>
    );
  }
  return (
    <Disclosure
      className={cn("min-w-0", WIDTH[block.width])}
      defaultOpen={!block.collapsed}
    >
      <DisclosureTrigger className="flex w-full items-center gap-2 rounded-md py-1 text-left hover:bg-alpha-4 focus-visible:ring-2 focus-visible:ring-line-strong">
        <CaretDownIcon
          aria-hidden
          className="size-3.5 shrink-0 -rotate-90 text-ink-muted transition-[rotate,opacity] duration-enter ease-out group-data-[panel-open]/disclosure:rotate-0 motion-reduce:transition-none"
        />
        {header}
      </DisclosureTrigger>
      <DisclosurePanel>{body}</DisclosurePanel>
    </Disclosure>
  );
}
