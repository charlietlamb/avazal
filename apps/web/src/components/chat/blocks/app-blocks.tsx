import { cn } from "@avazal/ui/lib/utils";
import type { AppBlock } from "@/chat/app-content/app-content";
import { ActionScopeProvider } from "@/components/chat/blocks/block-actions";
import { BlockView } from "@/components/chat/blocks/block-view";

interface Placed {
  readonly block: AppBlock;
  readonly index: number;
}

const STANDALONE: ReadonlySet<AppBlock["kind"]> = new Set([
  "fields",
  "actions",
]);

const sectionsOf = (placed: readonly Placed[]) =>
  placed.reduce<Placed[][]>((sections, entry) => {
    const last = sections.at(-1);
    const joins =
      last !== undefined &&
      !STANDALONE.has(entry.block.kind) &&
      !STANDALONE.has(last[0]?.block.kind ?? "actions");
    if (joins) {
      last.push(entry);
    } else {
      sections.push([entry]);
    }
    return sections;
  }, []);

const footerStart = (placed: readonly Placed[]) => {
  const start = placed.findLastIndex((entry) => entry.block.kind !== "context");
  return start === -1 ? placed.length : start + 1;
};

const isCard = (blocks: readonly AppBlock[]) =>
  blocks.some((block) => STANDALONE.has(block.kind));

function Placed({ entries }: { readonly entries: readonly Placed[] }) {
  return entries.map(({ block, index }) => (
    <BlockView
      block={block}
      id={`block:${index}`}
      key={`${block.kind}:${index}`}
    />
  ));
}

function AppCard({ blocks }: { readonly blocks: readonly AppBlock[] }) {
  const placed = blocks.map((block, index) => ({ block, index }));
  const split = footerStart(placed);
  return (
    <>
      <div
        className="flex flex-col overflow-hidden rounded-lg bg-alpha-4 ring-1 ring-border ring-inset"
        data-app-card=""
      >
        {sectionsOf(placed.slice(0, split)).map((section) => (
          <div
            className="flex flex-col gap-2.5 border-border not-first:border-t px-3.5 py-3"
            key={`section:${section[0]?.index}`}
          >
            <Placed entries={section} />
          </div>
        ))}
      </div>
      <Placed entries={placed.slice(split)} />
    </>
  );
}

export function AppBlocks({
  blocks,
  card = false,
  className,
}: {
  readonly blocks: readonly AppBlock[];
  readonly card?: boolean;
  readonly className?: string;
}) {
  return (
    <div className={cn("flex w-160 max-w-full flex-col gap-2.5", className)}>
      <ActionScopeProvider>
        {card && isCard(blocks) ? (
          <AppCard blocks={blocks} />
        ) : (
          <Placed entries={blocks.map((block, index) => ({ block, index }))} />
        )}
      </ActionScopeProvider>
    </div>
  );
}
