import type { RichTextBlock } from "@avazal/schema/chat/messages/rich-text";
import type { ComponentType } from "react";
import type {
  RichBlockProps,
  RichBlockTag,
} from "@/components/chat/rich/blocks/block-props";
import { CodeRunBlock } from "@/components/chat/rich/blocks/code-run-block";
import { ListBlock } from "@/components/chat/rich/blocks/list-block";
import { QuoteBlock } from "@/components/chat/rich/blocks/quote-block";
import { SectionBlock } from "@/components/chat/rich/blocks/section-block";

const RICH_BLOCK: {
  readonly [T in RichBlockTag]: ComponentType<RichBlockProps<T>>;
} = {
  Code: CodeRunBlock,
  List: ListBlock,
  Quote: QuoteBlock,
  Section: SectionBlock,
};

export function RichBlock({ block }: { readonly block: RichTextBlock }) {
  const View = RICH_BLOCK[block._tag] as ComponentType<
    RichBlockProps<RichBlockTag>
  >;
  return <View block={block} />;
}
