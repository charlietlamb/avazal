import { TickGlyph } from "@avazal/ui/components/table-toolbar/sheet-icons";

export function TaskCheckbox({ checked }: { readonly checked: boolean }) {
  if (checked) {
    return (
      <span
        className="flex size-3.5 shrink-0 items-center justify-center rounded-full bg-ink-subtle text-panel"
        data-design="todo-check-done"
      >
        <TickGlyph />
      </span>
    );
  }
  return (
    <span
      className="inset-ring-[1.25px] inset-ring-ink-subtle flex size-3.5 shrink-0 items-center justify-center rounded-full text-ink-faint"
      data-design="todo-check"
    />
  );
}
