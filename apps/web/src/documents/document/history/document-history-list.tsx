import {
  type DocumentId,
  DocumentRevisionId,
} from "@avazal/schema/documents/documents";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { useQuery } from "@tanstack/react-query";
import { documentHistoryQuery } from "@/documents/api/documents-queries";
import { DocumentHistoryRow } from "@/documents/document/history/document-history-row";

const PLACEHOLDER_ROWS = [1, 2, 3, 4, 5].map((index) => ({
  id: DocumentRevisionId.make(`drev_placeholder${index.toString()}`),
  createdAt: new Date(Date.UTC(2026, 9, 29, 9, index * 7)).toISOString(),
  origin: "native" as const,
  actorId: "placeholder",
}));

export function DocumentHistoryList({
  id,
  onOpen,
}: {
  readonly id: DocumentId;
  readonly onOpen: (revisionId: DocumentRevisionId) => void;
}) {
  const history = useQuery(documentHistoryQuery(id));
  if (history.isError) {
    return (
      <DialogFrame.Failure
        reason="Try again in a moment."
        title="Couldn't load version history"
      />
    );
  }
  return (
    <SkeletonScope loading={history.isPending}>
      <ol aria-label="Versions" className="grid gap-3">
        {(history.data ?? PLACEHOLDER_ROWS).map((revision) => (
          <DocumentHistoryRow
            key={revision.id}
            onOpen={() => onOpen(revision.id)}
            revision={revision}
          />
        ))}
      </ol>
    </SkeletonScope>
  );
}
