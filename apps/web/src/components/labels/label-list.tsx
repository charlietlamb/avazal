import { MAX_SMART_LABELS, type SmartLabel } from "@avazal/schema/mail-ai";
import { Button } from "@avazal/ui/components/button";
import { PlusIcon } from "@phosphor-icons/react";
import { LabelListEmpty } from "@/components/labels/label-list-empty";
import { LabelListItem } from "@/components/labels/label-list-item";
import { LIMIT_MESSAGE } from "@/labels/label-save-error";
import type { LabelEditTarget } from "@/labels/label-settings-state";

export function LabelList({
  editing,
  labels,
  onSelect,
}: {
  readonly editing: LabelEditTarget | null;
  readonly labels: readonly SmartLabel[];
  readonly onSelect: (target: LabelEditTarget) => void;
}) {
  const full = labels.length >= MAX_SMART_LABELS;
  return (
    <div className="flex flex-col rounded-xl bg-panel shadow-panel">
      <header className="flex h-12 items-center justify-between gap-3 border-border border-b pr-2 pl-4">
        <h2 className="font-medium text-[13px] text-ink leading-4">
          Your labels{" "}
          <span className="pl-1 font-normal text-ink-faint text-xs tabular-nums">
            {labels.length} of {MAX_SMART_LABELS}
          </span>
        </h2>
        <Button
          disabled={full}
          onClick={() => onSelect("new")}
          size="mail-sm"
          variant="line"
        >
          <PlusIcon className="-ml-0.5 size-3.5" />
          New label
        </Button>
      </header>
      {labels.length === 0 ? (
        <LabelListEmpty onCreate={() => onSelect("new")} />
      ) : (
        <ul className="flex flex-col p-1.5">
          {labels.map((label) => (
            <li key={label.id}>
              <LabelListItem
                label={label}
                onSelect={() => onSelect(label.id)}
                selected={editing === label.id}
              />
            </li>
          ))}
        </ul>
      )}
      {full ? (
        <p className="border-border border-t px-4 py-3 text-ink-muted text-xs leading-4">
          {LIMIT_MESSAGE}
        </p>
      ) : null}
    </div>
  );
}
