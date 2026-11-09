import type { BlockProps } from "@/components/chat/blocks/block-props";
import { CardBlock } from "@/components/chat/blocks/layout/card-block";
export function CarouselBlock({ block, id }: BlockProps<"carousel">) {
  return (
    <section
      aria-label="Cards"
      className="flex min-w-0 snap-x snap-mandatory gap-3 overflow-x-auto pb-1"
    >
      {block.cards.map((card, at) => (
        <div className="flex w-72 shrink-0 snap-start" key={`card:${at}`}>
          <CardBlock block={card} id={`${id}:${at}`} />
        </div>
      ))}
    </section>
  );
}
