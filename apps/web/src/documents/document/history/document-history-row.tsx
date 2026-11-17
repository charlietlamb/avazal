import type { DocumentRevision } from "@avazal/schema/documents/documents";
import { Button } from "@avazal/ui/components/buttons/button";

export function DocumentHistoryRow({
  onOpen,
  revision,
}: {
  readonly onOpen: () => void;
  readonly revision: Pick<DocumentRevision, "createdAt" | "origin" | "actorId">;
}) {
  return (
    <li className="flex items-center justify-between gap-3 border-border border-b py-2 text-xs">
      <Button onClick={onOpen} size="sm" variant="quiet">
        {revision.origin === "remote" ? "Source update" : "Saved version"}
        {revision.actorId === null ? " · Deleted user" : ""}
      </Button>
      <time className="text-ink-muted" dateTime={revision.createdAt}>
        {new Date(revision.createdAt).toLocaleString()}
      </time>
    </li>
  );
}
