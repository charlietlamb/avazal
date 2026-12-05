import { Effect } from "effect";
import { cosine, LinkEmbedder } from "../../../../src/links/semantic";
import type { Item } from "./items";
import type { Unit } from "./unit";

const CONTEXT_WEIGHT = 0.85;

export interface Ranked {
  readonly item: Item;
  readonly score: number;
}

export const shortlist = (
  unit: Unit,
  items: readonly Item[],
  keep: number,
  pinned: ReadonlySet<string>
) =>
  Effect.gen(function* () {
    if (items.length === 0) {
      return [];
    }
    const embedder = yield* LinkEmbedder;
    const whole = [...unit.context, unit.focal].join("\n");
    const [focal, context, ...cards] = yield* embedder.embed([
      unit.focal,
      whole,
      ...items.map(({ card }) => card),
    ]);
    const scored = items.map((item, i) => {
      const card = cards[i] ?? new Float32Array();
      const pin = item.members.some(({ subject }) => pinned.has(subject));
      return {
        item,
        score:
          (pin ? 1 : 0) +
          Math.max(
            focal ? cosine(focal, card) : 0,
            context ? CONTEXT_WEIGHT * cosine(context, card) : 0
          ),
      };
    });
    return scored.sort((a, b) => b.score - a.score).slice(0, keep);
  });
