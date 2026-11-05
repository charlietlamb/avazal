import { Button } from "@avazal/ui/components/button";
import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";
import { useState } from "react";
import type { BlockProps } from "@/components/chat/blocks/block-props";
import { CardBlock } from "@/components/chat/blocks/card-block";
export function CarouselBlock({ block, id }: BlockProps<"carousel">) {
  const [selected, setSelected] = useState(0);
  const index = Math.min(selected, Math.max(0, block.cards.length - 1));
  return (
    <section
      aria-label="Cards"
      aria-roledescription="carousel"
      className="min-w-0"
    >
      <div className="grid">
        {block.cards.map((card, at) => (
          <div
            aria-hidden={at !== index}
            className="col-start-1 row-start-1 min-w-0"
            inert={at !== index}
            key={`card:${at}`}
            style={{ visibility: at === index ? "visible" : "hidden" }}
          >
            <CardBlock block={card} id={`${id}:${at}`} />
          </div>
        ))}
      </div>
      <div className="mt-2 flex items-center justify-end gap-2">
        <span
          aria-live="polite"
          className="text-ink-muted text-xs tabular-nums"
        >
          {block.cards.length ? index + 1 : 0} of {block.cards.length}
        </span>
        <Button
          aria-label="Previous card"
          disabled={index === 0}
          onClick={() => setSelected(index - 1)}
          size="icon-sm"
          variant="ghost"
        >
          <CaretLeftIcon />
        </Button>
        <Button
          aria-label="Next card"
          disabled={index >= block.cards.length - 1}
          onClick={() => setSelected(index + 1)}
          size="icon-sm"
          variant="ghost"
        >
          <CaretRightIcon />
        </Button>
      </div>
    </section>
  );
}
