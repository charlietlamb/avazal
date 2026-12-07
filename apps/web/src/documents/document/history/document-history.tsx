import type {
  DocumentId,
  DocumentRevisionId,
} from "@avazal/schema/documents/documents";
import { DialogPanel } from "@avazal/ui/components/dialog-frame/dialog-panel";
import { useState } from "react";
import { DocumentRevisionPreview } from "@/documents/document/document-revision-preview";
import { DocumentHistoryList } from "@/documents/document/history/document-history-list";

export function DocumentHistory({
  id,
  onClose,
}: {
  readonly id: DocumentId;
  readonly onClose: () => void;
}) {
  const [selected, setSelected] = useState<DocumentRevisionId | null>(null);
  return (
    <DialogPanel onClose={onClose} title="Version history" width="details">
      {selected === null ? (
        <div className="h-80 overflow-y-auto">
          <DocumentHistoryList id={id} onOpen={setSelected} />
        </div>
      ) : (
        <DocumentRevisionPreview
          id={id}
          onBack={() => setSelected(null)}
          onRestored={onClose}
          revisionId={selected}
        />
      )}
    </DialogPanel>
  );
}
