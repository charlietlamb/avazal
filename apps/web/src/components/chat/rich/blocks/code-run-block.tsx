import { CodeBlock } from "@avazal/ui/components/code/code-block";
import type { RichBlockProps } from "@/components/chat/rich/blocks/block-props";
import { Inlines } from "@/components/chat/rich/inline/inlines";

export function CodeRunBlock({ block }: RichBlockProps<"Code">) {
  const code = block.inlines
    .map((inline) =>
      inline._tag === "Text" ? inline.text : (inline.text ?? inline.url)
    )
    .join("");
  const linked = block.inlines.some((inline) => inline._tag === "Link");
  return (
    <CodeBlock className="w-160" code={code} language={block.language ?? null}>
      {linked ? <Inlines inlines={block.inlines} /> : null}
    </CodeBlock>
  );
}
