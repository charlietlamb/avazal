import { XIcon } from "@phosphor-icons/react";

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
    <span className="flex h-6 items-center gap-1.5 rounded-sm pr-1 pl-2 text-xs shadow-line">
      <span className="text-ink-muted">{name}</span>
      <span className="font-medium text-ink-body">{description}</span>
      <button
        aria-label={`Remove ${name} filter`}
        className="flex size-4 items-center justify-center rounded-xs text-icon outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4"
        onClick={onRemove}
        type="button"
      >
        <XIcon className="size-2.5" weight="bold" />
      </button>
    </span>
  );
}
