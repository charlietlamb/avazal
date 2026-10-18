import type { Category } from "@avazal/schema/mail";
import { cn } from "@avazal/ui/lib/utils";
import { CATEGORIES } from "@/mail/categories";

export function CategoryChip({ category }: { readonly category: Category }) {
  const { label, dot } = CATEGORIES[category];
  return (
    <span className="mr-1.5 flex h-[22px] items-center gap-1.5 rounded-[5px] px-2 text-ink-secondary text-xs leading-4 shadow-[inset_0_0_0_1px_var(--ring-line)]">
      <span className={cn("size-1.5 rounded-full", dot)} />
      {label}
    </span>
  );
}
