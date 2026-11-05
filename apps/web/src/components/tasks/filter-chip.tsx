import { SmallCloseGlyph } from "@/components/tasks/sheet-icons";

export function FilterChip({
  description,
  name,
  onRemove,
}: {
  readonly description: string;
  readonly name: string;
  readonly onRemove: () => void;
}) {
  return (
    <span
      className="flex h-6 shrink-0 items-center gap-1 rounded-sm bg-chip pr-1 pl-2 text-xs leading-4"
      data-design="todo-filter-chip"
    >
      <span className="text-ink-faint">{name}</span>
      <span className="font-medium text-ink-secondary">{description}</span>
      <button
        aria-label={`Remove ${name} filter`}
        className="flex rounded-xs text-icon outline-none hover:text-ink-secondary focus-visible:inset-ring focus-visible:inset-ring-ring"
        onClick={onRemove}
        type="button"
      >
        <SmallCloseGlyph />
      </button>
    </span>
  );
}
