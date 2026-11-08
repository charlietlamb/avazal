import type { DocumentId, FileNode } from "@avazal/schema/documents/documents";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import {
  CaretRightIcon,
  FolderIcon,
  FolderOpenIcon,
  MarkdownLogoIcon,
} from "@phosphor-icons/react";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { documentQuery } from "@/documents/api/documents-queries";
import { containsNode } from "@/documents/files/file-tree";

export function FileTreeRow({
  node,
  nodes,
  active,
  onSelect,
  depth = 0,
}: {
  readonly node: FileNode;
  readonly nodes: readonly FileNode[];
  readonly active: DocumentId | null;
  readonly onSelect: (node: FileNode) => void;
  readonly depth?: number;
}) {
  const folder = node.kind === "folder";
  const queryClient = useQueryClient();
  const prefetch = () => {
    if (!folder) {
      queryClient.prefetchQuery(documentQuery(node.id)).catch(() => undefined);
    }
  };
  const children = nodes.filter(
    (item) => item.parentId === node.id && item.id !== node.id
  );
  const holdsActive = containsNode(nodes, node.id, active);
  const [open, setOpen] = useState(children.length > 0 || holdsActive);
  const [revealed, setRevealed] = useState(active);
  if (revealed !== active) {
    setRevealed(active);
    if (holdsActive) {
      setOpen(true);
    }
  }
  let NodeIcon = MarkdownLogoIcon;
  if (folder) {
    NodeIcon = open ? FolderOpenIcon : FolderIcon;
  }
  return (
    <li>
      <button
        aria-current={active === node.id ? "page" : undefined}
        aria-expanded={folder ? open : undefined}
        className={cn(
          "flex h-6.5 w-full items-center gap-1.5 rounded-sm pr-2 text-left text-ink-secondary text-label outline-none hover:bg-alpha-4",
          FOCUS_RING,
          active === node.id && "bg-selected text-ink hover:bg-selected"
        )}
        onClick={() => {
          if (folder) {
            setOpen(!open);
          }
          onSelect(node);
        }}
        onFocus={prefetch}
        onPointerEnter={prefetch}
        style={{ paddingLeft: (folder ? 8 : 26) + depth * 16 }}
        type="button"
      >
        {folder ? (
          <span className="flex w-3 shrink-0 justify-center">
            <CaretRightIcon
              className={cn("size-2.5 text-ink-subtle", open && "rotate-90")}
              weight="bold"
            />
          </span>
        ) : null}
        <NodeIcon
          className={cn(
            "shrink-0",
            folder ? "size-3.75 text-icon" : "size-4 text-ink-faint",
            active === node.id && "text-ink"
          )}
        />
        <span className="truncate">{node.name}</span>
      </button>
      {folder && open && depth < 32 ? (
        <ul>
          {children.map((child) => (
            <FileTreeRow
              active={active}
              depth={depth + 1}
              key={child.id}
              node={child}
              nodes={nodes}
              onSelect={onSelect}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}
