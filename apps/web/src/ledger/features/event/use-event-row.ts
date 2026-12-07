import { useEventPaneNav } from "@/ledger/features/event/event-pane-context";

const reveal = (row: HTMLElement | null) =>
  row?.scrollIntoView({ block: "nearest" });

export function useEventRow(ids: readonly string[]) {
  const { open, openId } = useEventPaneNav();
  const selected = openId !== undefined && ids.includes(openId);
  return {
    selected,
    className: selected ? "bg-selected hover:bg-selected" : undefined,
    ref: selected ? reveal : undefined,
    toggle: () => open(selected ? undefined : ids[0]),
  };
}
