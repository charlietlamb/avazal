import { useKeymap } from "@avazal/ui/hooks/keyboard/use-keymap";
import { useEventPaneNav } from "@/ledger/features/event/event-pane-context";
import { useSourceOf } from "@/ledger/features/log/use-log-events";
import { usePrefetchEvents } from "@/ledger/features/log/use-prefetch-event";

export function useEventPane(eventId: string) {
  const { events, open } = useEventPaneNav();
  const sourceOf = useSourceOf();
  const index = events.findIndex((event) => event.id === eventId);
  const previous = index > 0 ? events[index - 1]?.id : undefined;
  const next = index >= 0 ? events[index + 1]?.id : undefined;
  usePrefetchEvents([previous, next]);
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
