import type { RichTextBlock } from "@avazal/schema/chat/messages/rich-text";

export type RichBlockTag = RichTextBlock["_tag"];

export interface RichBlockProps<T extends RichBlockTag> {
  readonly block: Extract<RichTextBlock, { readonly _tag: T }>;
}
