import type { Inline } from "@avazal/schema/chat/messages/rich-text";
import { RichInline } from "@/components/chat/rich/inline/rich-inline";

export function Inlines({ inlines }: { readonly inlines: readonly Inline[] }) {
  return inlines.map((inline, index) => (
    <RichInline inline={inline} key={`${inline._tag}:${index}`} />
  ));
}
