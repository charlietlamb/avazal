import type { DocumentId } from "@avazal/schema/documents/documents";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { PickerSearch } from "@avazal/ui/components/table-toolbar/picker-search";
import { PlusIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { DocumentItems } from "@/components/tasks/menus/document-items";
import { PaneAction } from "@/components/tasks/pane/pane-section";
import { usePrefetchDocuments } from "@/tasks/api/use-prefetch-documents";

export function TaskDocumentPicker({
  busy,
  failed,
  linked,
  onDocument,
  onUrl,
}: {
  readonly busy: boolean;
  readonly failed: boolean;
  readonly linked: ReadonlySet<DocumentId>;
  readonly onDocument: (id: DocumentId) => void;
  readonly onUrl: (url: string) => Promise<unknown>;
}) {
  usePrefetchDocuments();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  return (
    <DropdownMenu
      modal={false}
      onOpenChange={(next) => {
        setOpen(next);
        setSearch("");
      }}
      open={open}
    >
      <DropdownMenuTrigger render={<PaneAction />}>
        <PlusIcon />
        Link document
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <PickerSearch
          label="Search documents or paste a link"
          onChange={setSearch}
          value={search}
        />
        <DocumentItems
          busy={busy}
          failed={failed}
          linked={linked}
          onDocument={onDocument}
          onUrl={(url) =>
            onUrl(url)
              .then(() => setOpen(false))
              .catch(() => undefined)
          }
          term={search.trim()}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
