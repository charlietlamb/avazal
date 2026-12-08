import { TriggerDialog } from "@/components/triggers/compose/trigger-dialog";
import type { TriggersSearch } from "@/triggers/trigger-search";
import { useTriggersBackend } from "@/triggers/triggers-backend";

export function NewTriggerDialog({
  onClose,
  search,
}: {
  readonly onClose: () => void;
  readonly search: TriggersSearch;
}) {
  if (useTriggersBackend().layout !== "dialog") {
    return null;
  }
  return (
    <TriggerDialog
      linked={search.describe}
      onClose={onClose}
      open={search.compose === "new" || search.describe !== undefined}
      trigger={null}
    />
  );
}
