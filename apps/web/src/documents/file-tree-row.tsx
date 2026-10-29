import type { DocumentId, FileNode } from "@avazal/schema/documents";
import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { cn } from "@avazal/ui/lib/utils";
import {
  CaretRightIcon,
  FolderIcon,
  FolderOpenIcon,
  MarkdownLogoIcon,
} from "@phosphor-icons/react";
import { useState } from "react";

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
  const [open, setOpen] = useState(true);
  const folder = node.kind === "folder";
  let NodeIcon = MarkdownLogoIcon;
  if (folder) {
    NodeIcon = open ? FolderOpenIcon : FolderIcon;
  }
  const children = nodes.filter(
    (item) => item.parentId === node.id && item.id !== node.id
  );
  return (
    <li>
      <button
        aria-current={active === node.id ? "page" : undefined}
        aria-expanded={folder ? open : undefined}
        className={cn(
          "flex h-6.5 w-full items-center gap-1.5 rounded-[7px] pr-2 text-left text-ink-secondary text-label outline-none hover:bg-alpha-4",
          FOCUS_RING,
          active === node.id && "bg-selected text-ink"
        )}
        onClick={() => {
          if (folder) {
            setOpen(!open);
          }
          onSelect(node);
        }}
        style={{ paddingLeft: 8 + depth * 16 }}
        type="button"
      >
        {folder ? (
          <CaretRightIcon
            className={cn(
              "size-3 shrink-0 text-ink-subtle",
              open && "rotate-90"
            )}
          />
        ) : (
          <span className="w-3 shrink-0" />
        )}
        <NodeIcon className="size-3.5 shrink-0 text-icon" />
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
