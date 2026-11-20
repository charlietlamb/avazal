import type { DocumentId } from "@avazal/schema/documents/documents";
import { Button } from "@avazal/ui/components/buttons/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { PlusIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { DocumentItems } from "@/components/tasks/menus/document-items";
import { PickerSearch } from "@/components/tasks/menus/picker-search";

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
      <DropdownMenuTrigger render={<Button size="sm" variant="quiet" />}>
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
