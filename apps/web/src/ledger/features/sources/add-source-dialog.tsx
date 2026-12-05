import { Dialog, DialogContent } from "@avazal/ui/components/ui/dialog/dialog";
import { DialogHeader } from "@/ledger/components/dialog/dialog-header";
import { AddSourceForm } from "@/ledger/features/sources/add-source-form";
import { useSourcesSearch } from "@/ledger/features/sources/use-sources-search";

export function AddSourceDialog() {
  const { search, update } = useSourcesSearch();
  return (
    <Dialog
      onOpenChange={(open) => update({ add: open || undefined })}
      open={search.add === true}
    >
      <DialogContent look="display">
        <DialogHeader>Add source</DialogHeader>
        <AddSourceForm />
      </DialogContent>
    </Dialog>
  );
}
