import type { DocumentId, FileNode } from "@avazal/schema/documents/documents";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import {
  CaretRightIcon,
  ChatCircleIcon,
  FolderIcon,
  FolderOpenIcon,
  HashIcon,
  type Icon,
  LockSimpleIcon,
  MarkdownLogoIcon,
  SlackLogoIcon,
} from "@phosphor-icons/react";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { documentQuery } from "@/documents/api/documents-queries";
import {
  type FilePlace,
  type FileTreeItem,
  holdsNode,
} from "@/documents/files/file-tree";

const PLACE_ICONS: Partial<Record<FilePlace, Icon>> = {
  file: MarkdownLogoIcon,
  provider: SlackLogoIcon,
  channel: HashIcon,
  private: LockSimpleIcon,
};

const opensByDefault = (item: FileTreeItem, filtering: boolean) =>
  item.children.length > 0 &&
  (filtering || item.place === "folder" || item.place === "provider");

function useExpanded(
  item: FileTreeItem,
  active: DocumentId | null,
  filtering: boolean
) {
  const [open, setOpen] = useState(
    () => opensByDefault(item, filtering) || holdsNode(item, active)
  );
  const [revealed, setRevealed] = useState(active);
  if (revealed !== active) {
    setRevealed(active);
    if (holdsNode(item, active)) {
      setOpen(true);
    }
  }
  return { open, toggle: () => setOpen((value) => !value) };
}

export function FileTreeRow({
  item,
  active,
  onSelect,
  depth = 0,
  filtering = false,
}: {
  readonly item: FileTreeItem;
  readonly active: DocumentId | null;
  readonly onSelect: (node: FileNode) => void;
  readonly depth?: number;
  readonly filtering?: boolean;
}) {
  const { node } = item;
  const folder = item.place !== "file";
  const queryClient = useQueryClient();
  const prefetch = () => {
    if (!folder && node !== null) {
      queryClient.prefetchQuery(documentQuery(node.id)).catch(() => undefined);
    }
  };
  const { open, toggle } = useExpanded(item, active, filtering);
  const current = node !== null && active === node.id;
  const Folder = open ? FolderOpenIcon : FolderIcon;
  const PlaceIcon =
    item.place === "folder"
      ? Folder
      : (PLACE_ICONS[item.place] ?? ChatCircleIcon);
  return (
    <li>
      <button
        aria-current={current ? "page" : undefined}
        aria-expanded={folder ? open : undefined}
        className={cn(
          "flex h-6.5 w-full items-center gap-1.5 rounded-sm pr-2 text-left text-ink-secondary text-label outline-none hover:bg-alpha-4",
          FOCUS_RING,
          current && "bg-selected text-ink hover:bg-selected"
        )}
        onClick={() => {
          if (folder) {
            toggle();
          }
          if (node !== null) {
            onSelect(node);
          }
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
        <PlaceIcon
          className={cn(
            "shrink-0",
            folder ? "size-3.75 text-icon" : "size-4 text-ink-faint",
            current && "text-ink"
          )}
        />
        <span className="truncate">{item.name}</span>
      </button>
      {folder && open && depth < 32 ? (
        <ul>
          {item.children.map((child) => (
            <FileTreeRow
              active={active}
              depth={depth + 1}
              filtering={filtering}
              item={child}
              key={child.key}
              onSelect={onSelect}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}
