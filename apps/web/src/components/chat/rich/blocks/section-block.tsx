import { DataTableBlock } from "@/components/chat/blocks/data-table/data-table-block";
import type { RichBlockProps } from "@/components/chat/rich/blocks/block-props";
import { sectionParts } from "@/components/chat/rich/blocks/section-parts";
import { Inlines } from "@/components/chat/rich/inline/inlines";

export function SectionBlock({ block }: RichBlockProps<"Section">) {
  return sectionParts(block.inlines).map((part, index) =>
    part.kind === "table" ? (
      <DataTableBlock
        block={{ kind: "data_table", table: part.table }}
        id={`section-table:${index}`}
        key={`table:${index}`}
      />
    ) : (
      <p className="whitespace-pre-wrap" key={`text:${index}`}>
        <Inlines inlines={part.inlines} />
      </p>
    )
  );
}
