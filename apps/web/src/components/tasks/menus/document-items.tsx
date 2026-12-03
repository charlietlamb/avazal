import type { DocumentId } from "@avazal/schema/documents/documents";
import { DropdownMenuItem } from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_HINT, MENU_NOTE } from "@avazal/ui/lib/popup";
import { FileTextIcon, LinkIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import {
  documentCatalog,
  matchingDocuments,
} from "@/components/tasks/menus/document-catalog";
import { documentsQuery } from "@/documents/api/documents-queries";

const DOCUMENT_LINK = /^(?:https?:\/\/|\/files\?)/i;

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
  const library = useQuery({ ...documentsQuery(), select: documentCatalog });
  const isUrl = DOCUMENT_LINK.test(term);
  const candidates = matchingDocuments(library.data ?? [], term);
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
