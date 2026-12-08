import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { useNavigate } from "@tanstack/react-router";
import type { TriggersSearch } from "@/triggers/trigger-search";
import { useTriggersBackend } from "@/triggers/triggers-backend";

export function useOpenTrigger(
  selected: TriggerId | undefined,
  open: (change: TriggersSearch) => unknown
) {
  const { layout, paths } = useTriggersBackend();
  const navigate = useNavigate();
  return (id: TriggerId) => {
    if (layout === "dialog") {
      return navigate({ params: { triggerId: id }, to: paths.trigger });
    }
    return open({ trigger: id === selected ? undefined : id });
  };
}
