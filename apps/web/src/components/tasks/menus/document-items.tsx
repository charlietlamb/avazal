import type { DocumentId } from "@avazal/schema/documents/documents";
import { DropdownMenuItem } from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_HINT, MENU_NOTE } from "@avazal/ui/lib/popup";
import { FileTextIcon, LinkIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { documentsQuery } from "@/documents/api/documents-queries";
import { fileTrail } from "@/documents/files/file-tree";

const DOCUMENT_LINK = /^(?:https?:\/\/|\/files\?)/i;
const SHOWN = 8;

const statusOf = (pending: boolean, failed: boolean) => {
  if (pending) {
    return "Loading documents…";
  }
  return failed ? "Couldn’t load documents." : "No matching documents.";
};

export function DocumentItems({
  busy,
  failed,
  linked,
  onDocument,
  onUrl,
  term,
}: {
  readonly busy: boolean;
  readonly failed: boolean;
  readonly linked: ReadonlySet<DocumentId>;
  readonly onDocument: (id: DocumentId) => void;
  readonly onUrl: (url: string) => void;
  readonly term: string;
}) {
  const library = useQuery(documentsQuery());
  const nodes = library.data ?? [];
  const isUrl = DOCUMENT_LINK.test(term);
  const candidates = nodes
    .filter(({ kind }) => kind === "file")
    .toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map((node) => ({
      node,
      location: fileTrail(nodes, node.id)
        .slice(0, -1)
        .map(({ name }) => name)
        .join(" / "),
    }))
    .filter(({ node, location }) =>
      `${node.name} ${location}`.toLowerCase().includes(term.toLowerCase())
    )
    .slice(0, SHOWN);
  return (
    <>
      {isUrl && (
        <DropdownMenuItem
          closeOnClick={false}
          disabled={busy}
          onClick={() => onUrl(term)}
        >
          <LinkIcon />
          Link pasted document
        </DropdownMenuItem>
      )}
      {candidates.map(({ node, location }) => {
        const added = linked.has(node.id);
        return (
          <DropdownMenuItem
            disabled={busy || added}
            key={node.id}
            onClick={() => onDocument(node.id)}
          >
            <FileTextIcon />
            <span className="min-w-0 flex-1 truncate">{node.name}</span>
            <span className={`${MENU_HINT} max-w-28`}>
              {added ? "Linked" : location}
            </span>
          </DropdownMenuItem>
        );
      })}
      {!isUrl && candidates.length === 0 && (
        <p className={MENU_NOTE} role="status">
          {statusOf(library.isPending, library.isError)}
        </p>
      )}
      {failed && (
        <p className={MENU_NOTE} role="alert">
          That link isn’t a document Avazal can open.
        </p>
      )}
    </>
  );
}
