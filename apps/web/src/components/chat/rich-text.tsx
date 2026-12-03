import type {
  RichText,
  RichTextBlock,
} from "@avazal/schema/chat/messages/rich-text";
import { cn } from "@avazal/ui/lib/utils";
import { JumboSection } from "@/components/chat/rich/blocks/jumbo-section";
import { ListBlock } from "@/components/chat/rich/blocks/list-block";
import { RichBlock } from "@/components/chat/rich/blocks/rich-block";

const MAX_JUMBO = 23;

type ListRunBlock = Extract<RichTextBlock, { readonly _tag: "List" }>;

type Run =
  | { readonly kind: "block"; readonly block: RichTextBlock }
  | { readonly kind: "lists"; readonly lists: readonly ListRunBlock[] };

const runsOf = (blocks: readonly RichTextBlock[]): readonly Run[] =>
  blocks.reduce<Run[]>((runs, block) => {
    const last = runs.at(-1);
    if (block._tag === "List" && last?.kind === "lists") {
      runs[runs.length - 1] = { kind: "lists", lists: [...last.lists, block] };
    } else if (block._tag === "List") {
      runs.push({ kind: "lists", lists: [block] });
    } else {
      runs.push({ kind: "block", block });
    }
    return runs;
  }, []);

const BLANK = /^\s*$/;

export const isJumbo = (content: RichText) => {
  const [first, ...rest] = content.blocks;
  if (first?._tag !== "Section" || rest.length > 0) {
    return false;
  }
  const emoji = first.inlines.filter((inline) => inline._tag === "Emoji");
  return (
    emoji.length > 0 &&
    emoji.length <= MAX_JUMBO &&
    first.inlines.every(
      (inline) =>
        inline._tag === "Emoji" ||
        (inline._tag === "Text" && BLANK.test(inline.text))
    )
  );
};

export function RichTextView({
  className,
  content,
}: {
  readonly className?: string;
  readonly content: RichText;
}) {
  const jumbo = isJumbo(content);
  return (
    <div
      className={cn(
        "flex min-w-0 max-w-full flex-col gap-2 wrap-anywhere text-ink-body text-message",
        className,
        jumbo && "text-jumbo"
      )}
    >
      {runsOf(content.blocks).map((run, index) => {
        if (run.kind === "lists") {
          return (
            <div className="flex flex-col" key={`lists:${index}`}>
              {run.lists.map((list, at) => (
                <ListBlock block={list} key={`list:${at}`} />
              ))}
            </div>
          );
        }
        return jumbo && run.block._tag === "Section" ? (
          <JumboSection block={run.block} key="jumbo" />
        ) : (
          <RichBlock block={run.block} key={`${run.block._tag}:${index}`} />
        );
      })}
    </div>
  );
}
