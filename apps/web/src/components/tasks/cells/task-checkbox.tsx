import {
  HoverTickGlyph,
  PaneTickGlyph,
  TickGlyph,
} from "@avazal/ui/components/table-toolbar/sheet-icons";
import { cn } from "@avazal/ui/lib/utils";

const SIZE = {
  row: { box: "size-3.5", Tick: TickGlyph },
  pane: { box: "size-4", Tick: PaneTickGlyph },
} as const;

export type CheckSize = keyof typeof SIZE;

export function TaskCheckbox({
  checked,
  size = "row",
}: {
  readonly checked: boolean;
  readonly size?: CheckSize;
}) {
  const { box, Tick } = SIZE[size];
  if (checked) {
    return (
      <span
        className={cn(
          "flex shrink-0 items-center justify-center rounded-full bg-ink-subtle text-panel",
          box
        )}
        data-design="todo-check-done"
      >
        <Tick />
      </span>
    );
  }
  return (
    <span
      className={cn(
        "inset-ring-[1.25px] inset-ring-ink-subtle flex shrink-0 items-center justify-center rounded-full text-ink-faint group-enabled/check:group-hover/check:inset-ring-ink-faint",
        box
      )}
      data-design="todo-check"
    >
      <HoverTickGlyph className="hidden shrink-0 group-enabled/check:group-hover/check:block" />
    </span>
  );
}
