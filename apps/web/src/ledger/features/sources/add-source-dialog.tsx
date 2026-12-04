import { Dialog } from "@/ledger/components/dialog/dialog";
import { AddSourceForm } from "@/ledger/features/sources/add-source-form";
import { useSourcesSearch } from "@/ledger/features/sources/use-sources-search";

export function AddSourceDialog() {
  const { search, update } = useSourcesSearch();
  return (
    <Dialog
      onOpenChange={(open) => update({ add: open || undefined })}
      open={search.add === true}
    >
      <Dialog.Popup>
        <Dialog.Header>Add source</Dialog.Header>
        <AddSourceForm />
      </Dialog.Popup>
    </Dialog>
  );
}
