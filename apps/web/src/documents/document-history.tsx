import type { DocumentId } from "@avazal/schema/documents";
import { BaseDialog } from "@avazal/ui/components/dialog/base-dialog";
import { useQuery } from "@tanstack/react-query";
import { documentHistoryQuery } from "@/documents/documents-queries";

export function DocumentHistory({
  id,
  onClose,
}: {
  readonly id: DocumentId;
  readonly onClose: () => void;
}) {
  const history = useQuery(documentHistoryQuery(id));
  return (
    <BaseDialog onClose={onClose} open title="Version history">
      <div className="max-h-80 overflow-y-auto">
        {history.isPending ? (
          <p className="text-ink-muted">Loading versions…</p>
        ) : null}
        {history.isError ? (
          <p role="alert">Couldn't load version history.</p>
        ) : null}
        <ol className="grid gap-3">
          {history.data?.map((revision) => (
            <li
              className="flex items-center justify-between gap-3 border-border border-b py-2 text-xs"
              key={revision.id}
            >
              <span>
                {revision.origin === "remote"
                  ? "Source update"
                  : "Saved version"}
              </span>
              <time className="text-ink-muted" dateTime={revision.createdAt}>
                {new Date(revision.createdAt).toLocaleString()}
              </time>
            </li>
          ))}
        </ol>
      </div>
    </BaseDialog>
  );
}
