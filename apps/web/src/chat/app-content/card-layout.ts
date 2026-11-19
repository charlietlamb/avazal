import type { AppBlock } from "@/chat/app-content/app-content";

export interface BlockRun {
  readonly blocks: readonly AppBlock[];
  readonly start: number;
}

export interface CardLayout {
  readonly footer: BlockRun;
  readonly sections: readonly BlockRun[];
}

const DIVIDING: ReadonlySet<AppBlock["kind"]> = new Set(["fields", "actions"]);

const divides = (block: AppBlock | undefined) =>
  block !== undefined && DIVIDING.has(block.kind);

const holdsCardContent = (block: AppBlock): boolean =>
  divides(block) ||
  (block.kind === "container" && block.blocks.some(holdsCardContent));

export const formsCard = (blocks: readonly AppBlock[]) =>
  blocks.some(holdsCardContent);

const sectionsOf = (blocks: readonly AppBlock[]) =>
  blocks
    .reduce<{ start: number; blocks: AppBlock[] }[]>(
      (sections, block, start) => {
        const last = sections.at(-1);
        if (block.kind === "divider") {
          sections.push({ start: start + 1, blocks: [] });
        } else if (last && !divides(block) && !divides(last.blocks.at(-1))) {
          last.blocks.push(block);
        } else {
          sections.push({ start, blocks: [block] });
        }
        return sections;
      },
      []
    )
    .filter((section) => section.blocks.length > 0);

export const cardLayout = (blocks: readonly AppBlock[]): CardLayout | null => {
  if (!formsCard(blocks)) {
    return null;
  }
  const end = blocks.findLastIndex((block) => block.kind !== "context") + 1;
  return {
    sections: sectionsOf(blocks.slice(0, end)),
    footer: { start: end, blocks: blocks.slice(end) },
  };
};
