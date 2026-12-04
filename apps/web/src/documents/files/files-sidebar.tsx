import type { DocumentId, FileNode } from "@avazal/schema/documents/documents";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { PanelFrame } from "@avazal/ui/components/panel-frame/panel-frame";
import { SearchField } from "@avazal/ui/components/search-field/search-field";
import {
  FolderPlusIcon,
  MagnifyingGlassIcon,
  PlusIcon,
} from "@phosphor-icons/react";
import { useForm, useStore } from "@tanstack/react-form";
import { fileTree } from "@/documents/files/file-tree";
import { FileTreeRow } from "@/documents/files/file-tree-row";

const SIDEBAR_ICON_BUTTON =
  "rounded-sm text-icon hover:text-ink-secondary [&_svg]:size-3.75";

export function FilesSidebar({
  loading = false,
  nodes,
  active,
  onSelect,
  onCreate,
}: {
  readonly loading?: boolean;
  readonly nodes: readonly FileNode[];
  readonly active: DocumentId | null;
  readonly onSelect: (node: FileNode) => void;
  readonly onCreate: (kind: "file" | "folder") => void;
}) {
  const form = useForm({ defaultValues: { search: "" } });
  const query = useStore(form.store, (state) => state.values.search);
  const filtering = query.trim() !== "";
  const roots = fileTree(nodes, query);
  return (
    <PanelFrame.Sidebar aria-label="Files navigation" render={<aside />}>
      <div className="flex min-h-0 flex-1 flex-col gap-1.5 pt-1.5 pr-5 pl-2">
        <div className="flex h-7 shrink-0 items-center justify-between pr-1.5 pl-2.5">
          <h1 className="font-semibold text-ink text-label">Files</h1>
          <div className="flex items-center gap-0.5">
            <IconButton
              aria-label="New folder"
              className={SIDEBAR_ICON_BUTTON}
              look="bare-xs"
              onClick={() => onCreate("folder")}
            >
              <FolderPlusIcon />
            </IconButton>
            <IconButton
              aria-label="New document"
              className={SIDEBAR_ICON_BUTTON}
              look="bare-xs"
              onClick={() => onCreate("file")}
            >
              <PlusIcon />
            </IconButton>
          </div>
        </div>
        <form.Field name="search">
          {(field) => (
            <SearchField className="h-7 w-full">
              <SearchField.Icon render={<MagnifyingGlassIcon />} />
              <SearchField.Input
                onValue={field.handleChange}
                placeholder="Filter files"
                value={field.state.value}
              />
            </SearchField>
          )}
        </form.Field>
        <ul
          aria-label="Documents"
          className="no-scrollbar min-h-0 flex-1 overflow-y-auto pt-1.5"
        >
          {roots.map((item) => (
            <FileTreeRow
              active={active}
              filtering={filtering}
              item={item}
              key={`${query.trim()}:${item.key}`}
              onSelect={onSelect}
            />
          ))}
          {roots.length === 0 && !loading ? (
            <li>
              <EmptyState variant="sidebar">
                <EmptyState.Title>
                  {query === "" ? "No documents yet" : "No results"}
                </EmptyState.Title>
              </EmptyState>
            </li>
          ) : null}
        </ul>
      </div>
    </PanelFrame.Sidebar>
  );
}
