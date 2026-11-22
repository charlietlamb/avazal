import type { DataBlock } from "@avazal/ui/components/tables/data-table";
import { startTransition, useEffect, useState } from "react";

const FIRST_SCREEN =
  (globalThis as { __firstScreen?: number }).__firstScreen ?? 32;

const capBlocks = <Row>(
  blocks: readonly DataBlock<Row>[],
  cap: number
): DataBlock<Row>[] => {
  let left = cap;
  return blocks.map((block) => {
    if (block._tag === "Full") {
      return block;
    }
    const rows = block.rows.slice(0, Math.max(left, 0));
    left -= block.rows.length;
    return { ...block, rows };
  });
};

export function useFirstScreen<Row>(
  blocks: readonly DataBlock<Row>[],
  keys: readonly unknown[],
  capFirst: boolean
): readonly DataBlock<Row>[] {
  const [shown, setShown] = useState(() => ({ all: !capFirst, keys }));
  const changed = keys.some((key, index) => !Object.is(key, shown.keys[index]));
  if (changed) {
    setShown({ all: false, keys });
  }
  useEffect(() => {
    if (!shown.all) {
      startTransition(() => setShown((current) => ({ ...current, all: true })));
    }
  }, [shown]);
  return changed || !shown.all ? capBlocks(blocks, FIRST_SCREEN) : blocks;
}
