import type { RichBlockProps } from "@/components/chat/rich/blocks/block-props";
import { listMarker } from "@/components/chat/rich/blocks/list-marker";
import { Inlines } from "@/components/chat/rich/inline/inlines";

export function ListBlock({ block }: RichBlockProps<"List">) {
  const Tag = block.style === "ordered" ? "ol" : "ul";
  return (
    <Tag
      className="flex flex-col"
      style={{ paddingLeft: `calc(var(--spacing) * ${5 * block.indent})` }}
    >
      {block.items.map((item, index) => (
        <li className="flex gap-2" key={`item:${index}`}>
          <span
            aria-hidden="true"
            className="w-4.5 shrink-0 text-right text-ink-faint"
          >
            {listMarker(block, index)}
          </span>
          <span className="min-w-0 whitespace-pre-wrap">
            <Inlines inlines={item} />
          </span>
        </li>
      ))}
    </Tag>
  );
}
