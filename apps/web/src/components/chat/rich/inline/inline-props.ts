import type { Inline } from "@avazal/schema/chat/messages/rich-text";

export type InlineTag = Inline["_tag"];

export interface InlineProps<T extends InlineTag> {
  readonly inline: Extract<Inline, { readonly _tag: T }>;
}
