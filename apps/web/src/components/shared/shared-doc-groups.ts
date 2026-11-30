import type { DocBlock } from "@/components/shared/shared-api";

export type DocCheck = Extract<DocBlock, { _tag: "Check" }>;
export type DocProse = Exclude<DocBlock, DocCheck>;

export type DocGroup =
  | { readonly _tag: "Prose"; readonly blocks: readonly DocProse[] }
  | { readonly _tag: "Checks"; readonly checks: readonly DocCheck[] };

const isCheck = (block: DocBlock): block is DocCheck => block._tag === "Check";

const extend = (group: DocGroup, block: DocBlock): DocGroup | null => {
  if (group._tag === "Checks" && isCheck(block)) {
    return { ...group, checks: [...group.checks, block] };
  }
  if (group._tag === "Prose" && !isCheck(block)) {
    return { ...group, blocks: [...group.blocks, block] };
  }
  return null;
};

const start = (block: DocBlock): DocGroup =>
  isCheck(block)
    ? { _tag: "Checks", checks: [block] }
    : { _tag: "Prose", blocks: [block] };

export const groupBlocks = (blocks: readonly DocBlock[]) => {
  const groups: DocGroup[] = [];
  for (const block of blocks) {
    const last = groups.at(-1);
    const grown = last === undefined ? null : extend(last, block);
    if (grown === null) {
      groups.push(start(block));
    } else {
      groups[groups.length - 1] = grown;
    }
  }
  return groups;
};
