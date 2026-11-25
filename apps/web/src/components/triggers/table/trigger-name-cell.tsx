import { PencilGlyph } from "@avazal/ui/components/table-toolbar/sheet-icons";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

const CELL =
  "relative flex h-full min-w-0 flex-1 items-center gap-2.5 pr-3 pl-9.5 text-ink text-label leading-4.5";

export function TriggerNameCell({
  editable,
  trailing,
  trigger,
}: {
  readonly editable: boolean;
  readonly trailing?: ReactNode;
  readonly trigger: { readonly id: string; readonly name: string };
}) {
  const name = (
    <span className="min-w-0 flex-1 truncate in-data-off:opacity-45">
      {trigger.name}
    </span>
  );
  if (!editable) {
    return (
      <span className={CELL}>
        {name}
        {trailing}
      </span>
    );
  }
  return (
    <span className={CELL}>
      <Link
        aria-label={`Edit ${trigger.name}`}
        className="absolute inset-0 outline-none focus-visible:inset-ring focus-visible:inset-ring-ink-muted"
        data-row-link=""
        params={{ triggerId: trigger.id }}
        to="/settings/triggers/$triggerId"
      />
      {name}
      {trailing ?? (
        <span className="pointer-events-none flex size-5.5 shrink-0 items-center justify-center rounded-[5px] text-ink-muted opacity-0 group-hover/row:opacity-100">
          <PencilGlyph className="size-3" />
        </span>
      )}
    </span>
  );
}
