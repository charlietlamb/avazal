import { useKeymap } from "@avazal/ui/hooks/keyboard/use-keymap";
import { useLogItems, useSourceOf } from "@/ledger/features/log/use-log-events";
import {
  useLogSearch,
  useOpenEvent,
} from "@/ledger/features/log/use-log-search";

export function useEventPane(eventId: string) {
  const { search } = useLogSearch();
  const events = useLogItems(search).data.flatMap((item) =>
    item.kind === "event" ? [item.event] : []
  );
  const sourceOf = useSourceOf();
  const open = useOpenEvent();
  const index = events.findIndex((event) => event.id === eventId);
  const previous = index > 0 ? events[index - 1]?.id : undefined;
  const next = index >= 0 ? events[index + 1]?.id : undefined;
  const step = (id: string | undefined) => () => {
    if (id) {
      open(id);
    }
    return id !== undefined;
  };
  const close = () => open(undefined);

  useKeymap({
    escape: () => {
      close();
      return true;
    },
    up: step(previous),
    k: step(previous),
    down: step(next),
    j: step(next),
  });

  return {
    close,
    listed: events[index],
    next: next ? step(next) : undefined,
    previous: previous ? step(previous) : undefined,
    sourceOf,
  };
}
