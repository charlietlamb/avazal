import { tagVariants } from "@avazal/ui/lib/tag-variants";

export function RowSortingTag({ sorting }: { readonly sorting: boolean }) {
  if (!sorting) {
    return null;
  }
  return (
    <span
      className={tagVariants({ className: "text-ink-faint", size: "xs" })}
      title="Avazal is still deciding which tab this belongs in"
    >
      Sorting
    </span>
  );
}
