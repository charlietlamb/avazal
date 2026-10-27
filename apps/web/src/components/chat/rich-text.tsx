import type {
  Inline,
  RichText,
  RichTextBlock,
} from "@avazal/schema/chat-rich-text";
import { cn } from "@avazal/ui/lib/utils";
import { CodeBlock } from "@/components/chat/code-block";
import { QuoteBar } from "@/components/chat/quote-bar";
import { RichInline } from "@/components/chat/rich-inline";

const INDENT = ["", "pl-5", "pl-10", "pl-15"] as const;
const BULLETS = ["•", "◦", "▪"] as const;
const MAX_JUMBO = 23;
const ALPHA_START = 97;
const ROMAN: readonly [number, string][] = [
  [10, "x"],
  [9, "ix"],
  [5, "v"],
  [4, "iv"],
  [1, "i"],
];

type ListBlock = Extract<RichTextBlock, { readonly _tag: "List" }>;

const roman = (value: number): string => {
  const step = ROMAN.find(([size]) => size <= value);
  return step === undefined ? "" : step[1] + roman(value - step[0]);
};

const orderedMarker = (indent: number, number: number) => {
  const level = indent % 3;
  if (level === 1) {
    return `${String.fromCharCode(ALPHA_START + ((number - 1) % 26))}.`;
  }
  return level === 2 ? `${roman(number)}.` : `${number}.`;
};

const marker = (block: ListBlock, index: number) =>
  block.style === "ordered"
    ? orderedMarker(block.indent, index + 1 + (block.offset ?? 0))
    : BULLETS[block.indent % BULLETS.length];

function Inlines({
  inlines,
  jumbo = false,
}: {
  readonly inlines: readonly Inline[];
  readonly jumbo?: boolean;
}) {
  return inlines.map((inline, index) => (
    <RichInline inline={inline} jumbo={jumbo} key={`${inline._tag}:${index}`} />
  ));
}

function List({ block }: { readonly block: ListBlock }) {
  const Tag = block.style === "ordered" ? "ol" : "ul";
  return (
    <Tag className={cn("flex flex-col", INDENT[Math.min(block.indent, 3)])}>
      {block.items.map((item, index) => (
        <li className="flex gap-1.5" key={`item:${index}`}>
          <span
            aria-hidden="true"
            className={cn(
              "shrink-0 text-ink-muted",
              block.style === "ordered" ? "min-w-3.5" : "w-2.5"
            )}
          >
            {marker(block, index)}
          </span>
          <span className="min-w-0 whitespace-pre-wrap">
            <Inlines inlines={item} />
          </span>
        </li>
      ))}
    </Tag>
  );
}

function Block({ block }: { readonly block: RichTextBlock }) {
  switch (block._tag) {
    case "Section":
      return (
        <p className="whitespace-pre-wrap">
          <Inlines inlines={block.inlines} />
        </p>
      );
    case "Quote":
      return (
        <blockquote className="flex gap-3 text-ink-muted">
          <QuoteBar />
          <span className="whitespace-pre-wrap">
            <Inlines inlines={block.inlines} />
          </span>
        </blockquote>
      );
    case "Code": {
      const code = block.inlines
        .map((inline) =>
          inline._tag === "Text" ? inline.text : (inline.text ?? inline.url)
        )
        .join("");
      const linked = block.inlines.some((inline) => inline._tag === "Link");
      return (
        <CodeBlock code={code} language={block.language ?? null}>
          {linked ? <Inlines inlines={block.inlines} /> : null}
        </CodeBlock>
      );
    }
    default:
      return <List block={block} />;
  }
}

type Run =
  | { readonly kind: "block"; readonly block: RichTextBlock }
  | { readonly kind: "lists"; readonly lists: readonly ListBlock[] };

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
        "flex flex-col gap-1 text-ink-body text-message",
        className,
        jumbo && "text-jumbo"
      )}
    >
      {runsOf(content.blocks).map((run, index) => {
        if (run.kind === "lists") {
          return (
            <div className="flex flex-col pl-1" key={`lists:${index}`}>
              {run.lists.map((list, at) => (
                <List block={list} key={`list:${at}`} />
              ))}
            </div>
          );
        }
        return jumbo && run.block._tag === "Section" ? (
          <p className="flex flex-wrap gap-1" key="jumbo">
            <Inlines inlines={run.block.inlines} jumbo />
          </p>
        ) : (
          <Block block={run.block} key={`${run.block._tag}:${index}`} />
        );
      })}
    </div>
  );
}
