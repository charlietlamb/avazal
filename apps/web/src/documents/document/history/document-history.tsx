import type {
  DocumentId,
  DocumentRevisionId,
} from "@avazal/schema/documents/documents";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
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
    <DialogFrame onClose={onClose} open width="details">
      <DialogFrame.Header>
        <DialogFrame.Heading>
          <DialogFrame.Title>Version history</DialogFrame.Title>
        </DialogFrame.Heading>
        <DialogFrame.Close />
      </DialogFrame.Header>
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
    </DialogFrame>
  );
}
