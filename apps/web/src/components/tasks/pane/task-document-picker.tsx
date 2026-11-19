import type { DocumentId } from "@avazal/schema/documents/documents";
import { Button } from "@avazal/ui/components/buttons/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import {
  Command,
  CommandInput,
  CommandItem,
  CommandList,
} from "@avazal/ui/components/ui/dialog/command";
import { PlusIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { documentsQuery } from "@/documents/api/documents-queries";
import { fileTrail } from "@/documents/files/file-tree";

const documentLinkPrefix = /^(?:https?:\/\/|\/files\?)/i;

export function TaskDocumentPicker({
  linked,
  onDocument,
  onUrl,
  busy,
  failed,
}: {
  readonly linked: ReadonlySet<DocumentId>;
  readonly onDocument: (id: DocumentId) => Promise<unknown>;
  readonly onUrl: (url: string) => Promise<unknown>;
  readonly busy: boolean;
  readonly failed: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const library = useQuery({ ...documentsQuery(), enabled: open });
  const nodes = library.isError ? [] : (library.data ?? []);
  const term = search.trim();
  const isUrl = documentLinkPrefix.test(term);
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
    );
  const select = (action: Promise<unknown>) => {
    action
      .then(() => {
        setSearch("");
        setOpen(false);
      })
      .catch(() => undefined);
  };
  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger render={<Button size="sm" variant="quiet" />}>
        <PlusIcon />
        Link document
      </PopoverTrigger>
      <PopoverContent aria-label="Link document" className="w-80 p-0">
        <Command shouldFilter={false}>
          <CommandInput
            aria-label="Search documents or paste a link"
            onValueChange={setSearch}
            placeholder="Search documents or paste a link"
            value={search}
          />
          <CommandList>
            {isUrl && (
              <CommandItem
                disabled={busy}
                onSelect={() => select(onUrl(term))}
                value={term}
              >
                Link pasted document
              </CommandItem>
            )}
            {candidates.map(({ node, location }) => {
              const added = linked.has(node.id);
              return (
                <CommandItem
                  disabled={busy || added}
                  key={node.id}
                  onSelect={() => select(onDocument(node.id))}
                  value={node.id}
                >
                  <span className="min-w-0 flex-1 truncate">{node.name}</span>
                  <span className="max-w-28 truncate text-ink-muted text-xs">
                    {added ? "Linked" : location}
                  </span>
                </CommandItem>
              );
            })}
            {!isUrl && candidates.length === 0 && (
              <p className="px-3 py-2 text-ink-muted text-xs" role="status">
                {library.isPending
                  ? "Loading documents…"
                  : "No matching documents."}
              </p>
            )}
          </CommandList>
          {(failed || library.isError) && (
            <p className="px-3 py-2 text-ink-muted text-xs" role="alert">
              {failed
                ? "Couldn’t link this document. Try again."
                : "Couldn’t load documents."}
            </p>
          )}
        </Command>
      </PopoverContent>
    </Popover>
  );
}
