import type { DocumentId, FileNode } from "@avazal/schema/documents";
import { Button } from "@avazal/ui/components/button";
import { SearchField } from "@avazal/ui/components/search-field";
import {
  FolderPlusIcon,
  MagnifyingGlassIcon,
  PlusIcon,
} from "@phosphor-icons/react";
import { useForm, useStore } from "@tanstack/react-form";
import { SIDEBAR_PANEL } from "@/components/shell/app-sidebar-style";
import { visibleFiles } from "@/documents/file-tree";
import { FileTreeRow } from "@/documents/file-tree-row";

export function FilesSidebar({
  nodes,
  active,
  onSelect,
  onCreate,
}: {
  readonly nodes: readonly FileNode[];
  readonly active: DocumentId | null;
  readonly onSelect: (node: FileNode) => void;
  readonly onCreate: (kind: "file" | "folder") => void;
}) {
  const form = useForm({ defaultValues: { search: "" } });
  const query = useStore(form.store, (state) => state.values.search);
  const shown = visibleFiles(nodes, query);
  const ids = new Set(shown.map((node) => node.id));
  const roots = shown.filter(
    (node) => node.parentId === null || !ids.has(node.parentId)
  );
  return (
    <aside aria-label="Files navigation" className={SIDEBAR_PANEL}>
      <div className="flex h-8 items-center justify-between px-4">
        <h1 className="font-semibold text-ink text-label">Files</h1>
        <div className="flex items-center gap-1">
          <Button
            aria-label="New folder"
            onClick={() => onCreate("folder")}
            size="icon-xs"
            variant="quiet"
          >
            <FolderPlusIcon />
          </Button>
          <Button
            aria-label="New document"
            onClick={() => onCreate("file")}
            size="icon-xs"
            variant="quiet"
          >
            <PlusIcon />
          </Button>
        </div>
      </div>
      <div className="px-3 pt-1 pb-2">
        <form.Field name="search">
          {(field) => (
            <SearchField className="w-full">
              <SearchField.Icon render={<MagnifyingGlassIcon />} />
              <SearchField.Input
                onValue={field.handleChange}
                placeholder="Filter files"
                value={field.state.value}
              />
            </SearchField>
          )}
        </form.Field>
      </div>
      <ul
        aria-label="Documents"
        className="min-h-0 flex-1 overflow-y-auto px-2"
      >
        {roots.map((node) => (
          <FileTreeRow
            active={active}
            key={`${query.trim()}:${node.id}`}
            node={node}
            nodes={shown}
            onSelect={onSelect}
          />
        ))}
        {roots.length === 0 ? (
          <li className="px-2 py-4 text-ink-muted">
            {query === ""
              ? "Your documents will appear here."
              : "No matching files."}
          </li>
        ) : null}
      </ul>
    </aside>
  );
}
