import { CodeBlock } from "@avazal/ui/components/code/code-block";
import { SlackInline } from "@/ledger/features/event/slack-inline";
import type { SlackBlock as Block } from "@/ledger/features/event/slack-markup";

export function SlackBlock({ block }: { readonly block: Block }) {
  if (block.kind === "code") {
    return <CodeBlock code={block.text} language={null} />;
  }
  const Tag = block.kind === "quote" ? "blockquote" : "p";
  return (
    <Tag
      className={
        block.kind === "quote"
          ? "pl-3 shadow-[inset_2px_0_0_var(--color-line-strong)]"
          : undefined
      }
    >
      {block.runs.map((run, index) => (
        <SlackInline key={`${run.kind}:${index}`} run={run} />
      ))}
    </Tag>
  );
}
