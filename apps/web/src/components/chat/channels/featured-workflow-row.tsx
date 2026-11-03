import type { FeaturedWorkflow } from "@avazal/schema/chat-featured-workflows";
import { ArrowDownIcon, ArrowUpIcon, XIcon } from "@phosphor-icons/react";

const ROW_BUTTON = "rounded-item p-1 text-icon hover:bg-menu-selected";
const MOVE_BUTTON = `${ROW_BUTTON} disabled:opacity-40`;

export function FeaturedWorkflowRow({
  index,
  item,
  last,
  onMove,
  onRemove,
}: {
  readonly index: number;
  readonly item: FeaturedWorkflow;
  readonly last: boolean;
  readonly onMove: (index: number, delta: number) => void;
  readonly onRemove: (id: FeaturedWorkflow["id"]) => void;
}) {
  const name = item.title || "workflow";
  return (
    <div className="flex h-10 items-center gap-2 rounded-item border border-border px-2">
      <span className="w-4 text-ink-subtle text-xs">{index + 1}</span>
      <span className="min-w-0 flex-1 truncate text-ink text-label">
        {item.title || "Workflow"}
      </span>
      <button
        aria-label={`Move ${name} up`}
        className={MOVE_BUTTON}
        disabled={index === 0}
        onClick={() => onMove(index, -1)}
        type="button"
      >
        <ArrowUpIcon size={14} />
      </button>
      <button
        aria-label={`Move ${name} down`}
        className={MOVE_BUTTON}
        disabled={last}
        onClick={() => onMove(index, 1)}
        type="button"
      >
        <ArrowDownIcon size={14} />
      </button>
      <button
        aria-label={`Remove ${name}`}
        className={ROW_BUTTON}
        onClick={() => onRemove(item.id)}
        type="button"
      >
        <XIcon size={14} />
      </button>
    </div>
  );
}
